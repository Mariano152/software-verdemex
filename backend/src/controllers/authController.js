import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { userModel } from '../models/userModel.js';
import { driverModel } from '../models/driverModel.js';
import { vehicleModel } from '../models/vehicleModel.js';
import { isSuperuser } from '../config/permissions.js';

import { JWT_ALGORITHM, JWT_EXPIRY, JWT_SECRET } from '../config/jwt.js';
import { DOWNLOAD_TOKEN_EXPIRY, signDownloadToken } from '../middleware/auth.js';
import { LOGIN_ACCOUNT_BLOCKED_BODY, loginFailureTracker } from '../utils/loginFailureTracker.js';

const INVALID_CREDENTIALS = 'Usuario o contraseña incorrectos.';
// Hash bcrypt de relleno: se compara aunque el usuario no exista, para que el
// tiempo de respuesta no revele qué cuentas existen.
const DUMMY_PASSWORD_HASH = '$2b$10$L87RtGU0mEBd/tIX696zfuoG4ZHWFyQ67hZmgImLCFCpQrlAeI5S6';
const SEEDED_SUPERUSER_PASSWORD = 'admin123';

const buildAuthUser = (user) => ({
  id: user.id,
  email: user.email,
  username: user.username,
  firstName: user.first_name,
  lastName: user.last_name,
  name: `${user.first_name || ''} ${user.last_name || ''}`.trim(),
  role: user.role,
  driverId: user.driver_id || null,
  odooUserId: user.odoo_user_id || null,
  permissions: isSuperuser(user) ? 'all' : (user.permissions || []),
  isSuperuser: isSuperuser(user)
});

const buildToken = (user) => jwt.sign(
  {
    id: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
    driverId: user.driver_id || null,
    odooUserId: user.odoo_user_id || null,
    permissions: isSuperuser(user) ? 'all' : (user.permissions || []),
    isSuperuser: isSuperuser(user)
  },
  JWT_SECRET,
  { expiresIn: JWT_EXPIRY, algorithm: JWT_ALGORITHM }
);

export const authController = {
  // El registro público está deshabilitado: las cuentas solo las crea un
  // administrador desde POST /api/users (permiso users.manage).
  async register(req, res) {
    return res.status(403).json({
      error: 'El registro público está deshabilitado. Solicita una cuenta a un administrador.',
      message: 'El registro público está deshabilitado. Solicita una cuenta a un administrador.'
    });
  },

  async login(req, res) {
    try {
      const { identifier, email, username, password } = req.body || {};
      const loginIdentifier = identifier || username || email;

      if (typeof loginIdentifier !== 'string' || !loginIdentifier.trim() || typeof password !== 'string' || !password) {
        return res.status(400).json({ error: 'Ingresa tu usuario o correo y tu contraseña.' });
      }

      const user = await userModel.findByIdentifier(loginIdentifier.trim());
      if (!user) {
        await bcrypt.compare(password, DUMMY_PASSWORD_HASH).catch(() => false);
        return res.status(401).json({ error: INVALID_CREDENTIALS });
      }

      // Límite por cuenta (id de usuario): username y correo de la misma cuenta comparten contador.
      if (loginFailureTracker.isBlocked(user.id)) {
        return res.status(429).json({ ...LOGIN_ACCOUNT_BLOCKED_BODY });
      }

      const isPasswordValid = await bcrypt.compare(password, user.password || DUMMY_PASSWORD_HASH);
      if (!isPasswordValid) {
        loginFailureTracker.recordFailure(user.id);
        return res.status(401).json({ error: INVALID_CREDENTIALS });
      }

      if (isSuperuser(user) && password === SEEDED_SUPERUSER_PASSWORD) {
        // Nunca se registra la contraseña; solo el aviso.
        console.warn('[SEGURIDAD] La cuenta principal sigue usando la contraseña inicial de la migración 002. Cámbiala cuanto antes.');
      }

      await userModel.updateLastLogin(user.id);

      const token = buildToken(user);

      res.json({
        message: 'Login successful',
        token,
        user: buildAuthUser(user)
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Ocurrió un error interno. Inténtalo de nuevo más tarde.' });
    }
  },

  /**
   * POST /api/auth/download-token
   * Token de 15 minutos con purpose='download', válido solo como ?downloadToken=
   * en rutas GET de descarga. Evita poner el token de sesión (7 días) en URLs.
   */
  async createDownloadToken(req, res) {
    try {
      const user = await userModel.findById(req.user.id);
      if (!user) {
        return res.status(401).json({ error: 'Usuario no encontrado' });
      }
      res.json({ token: signDownloadToken(user), expiresIn: DOWNLOAD_TOKEN_EXPIRY });
    } catch (error) {
      console.error('Download token error:', error);
      res.status(500).json({ error: 'No se pudo preparar la descarga' });
    }
  },

  async logout(req, res) {
    try {
      console.log(`User ${req.user?.id} logged out`);
      res.json({ message: 'Logout successful' });
    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({ error: 'Ocurrió un error interno. Inténtalo de nuevo más tarde.' });
    }
  },

  async changePassword(req, res) {
    try {
      const { currentPassword, newPassword } = req.body || {};
      if (typeof currentPassword !== 'string' || !currentPassword) {
        return res.status(400).json({ error: 'Ingresa tu contraseña actual.' });
      }
      if (typeof newPassword !== 'string' || newPassword.length < 8) {
        return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
      }
      if (currentPassword === newPassword) {
        return res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la actual.' });
      }

      const credentials = await userModel.findCredentialsById(req.user.id);
      if (!credentials || !(await bcrypt.compare(currentPassword, credentials.password || DUMMY_PASSWORD_HASH))) {
        return res.status(400).json({ error: 'La contraseña actual no es correcta.' });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await userModel.updateOwnPassword(req.user.id, hashedPassword);
      return res.json({ message: 'Contraseña actualizada correctamente.' });
    } catch (error) {
      console.error('Change password error:', error);
      return res.status(500).json({ error: 'No se pudo cambiar la contraseña. Inténtalo de nuevo.' });
    }
  },

  async getProfile(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Sesión no iniciada' });
      }

      const user = await userModel.findById(req.user.id);
      if (!user) {
        return res.status(404).json({ error: 'Usuario no encontrado' });
      }

      res.json({ user: buildAuthUser(user) });
    } catch (error) {
      console.error('Get profile error:', error);
      res.status(500).json({ error: 'Ocurrió un error interno. Inténtalo de nuevo más tarde.' });
    }
  },

  async getDriverProfile(req, res) {
    try {
      // requireConductor ya cargó el usuario desde la BD (no se confía en los claims del token).
      const user = req.authUser || (req.user ? await userModel.findById(req.user.id) : null);
      if (!user) {
        return res.status(401).json({ error: 'Sesión no iniciada' });
      }
      if (user.role !== 'conductor') {
        return res.status(403).json({ error: 'Esta sección es solo para conductores' });
      }

      const driverId = user.driver_id;
      if (!driverId) {
        return res.status(404).json({ error: 'Tu cuenta no está vinculada a un conductor' });
      }

      const [driver, weeklyRatings, gasolineSignatureRecords] = await Promise.all([
        driverModel.getDriverById(driverId),
        driverModel.listDriverRatings(driverId),
        vehicleModel.listGasolineRecordsByDriver(driverId)
      ]);

      if (!driver) {
        return res.status(404).json({ error: 'Conductor no encontrado' });
      }

      res.json({
        user: buildAuthUser(user),
        driver: {
          ...driver,
          weeklyRatings,
          gasolineSignatureRecords
        }
      });
    } catch (error) {
      console.error('Get driver profile error:', error);
      res.status(500).json({ error: 'Ocurrió un error interno. Inténtalo de nuevo más tarde.' });
    }
  },

  async verifyToken(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Sesión no iniciada' });
      }

      const user = await userModel.findById(req.user.id);
      if (!user) {
        return res.status(404).json({ error: 'Usuario no encontrado' });
      }

      res.json({ valid: true, user: buildAuthUser(user) });
    } catch (error) {
      res.status(401).json({ error: 'Invalid token' });
    }
  }
};
