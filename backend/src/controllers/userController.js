import bcrypt from 'bcrypt';
import { userModel } from '../models/userModel.js';
import { driverModel } from '../models/driverModel.js';
import { isSuperuser, sanitizePermissions } from '../config/permissions.js';
import { odooService } from '../services/odooService.js';
import { changedAccessFields, checkLinkedAccountAuthorization, checkLinkedDeleteAuthorization, checkOdooLinkAuthorization, checkUserDeleteAuthorization, checkUserManagementAuthorization, effectiveOdooLink, validateIdentityFormat } from '../utils/userAccessRules.js';

/** Resumen de auditoría sin contraseña; registra el cambio de vínculo con Odoo (de → a). */
const auditUser = (res, { title, user, previousOdooId = null, payload, target = null }) => {
  const nextOdooId = effectiveOdooLink(payload);
  res.locals.audit = {
    title,
    entityId: user?.id ?? null,
    details: {
      usuario: user?.username || payload.username, rol: payload.role,
      permisos: payload.role === 'admin' ? payload.permissions : [],
      contrasenaCambiada: Boolean(payload.password),
      ...(target ? { camposDeAccesoCambiados: changedAccessFields(target, payload) } : {}),
      ...(nextOdooId !== (Number(previousOdooId) || null) ? { vinculoOdoo: { antes: Number(previousOdooId) || null, despues: nextOdooId } } : {})
    }
  };
};

const normalizeText = (value) => String(value || '').trim();
const normalizeLower = (value) => normalizeText(value).toLowerCase();

const buildUserPayload = (body = {}) => ({
  firstName: normalizeText(body.firstName),
  lastName: normalizeText(body.lastName),
  email: normalizeLower(body.email),
  username: normalizeLower(body.username),
  role: normalizeLower(body.role || 'operador'),
  password: normalizeText(body.password),
  driverId: normalizeText(body.driverId) || null,
  odooUserId: Number.parseInt(body.odooUserId, 10) || null,
  permissions: sanitizePermissions(body.permissions)
});

const formatUser = (user) => ({
  id: user.id,
  firstName: user.first_name,
  lastName: user.last_name,
  name: `${user.first_name || ''} ${user.last_name || ''}`.trim(),
  email: user.email,
  username: user.username,
  role: user.role,
  driverId: user.driver_id || null,
  odooUserId: user.odoo_user_id || null,
  driverName: user.driver_name || null,
  createdAt: user.created_at,
  updatedAt: user.updated_at,
  permissions: isSuperuser(user) ? 'all' : (user.permissions || []),
  isSuperuser: isSuperuser(user)
});

const ODOO_LINK_UNAVAILABLE = 'No pudimos consultar los vendedores de Odoo para validar el vínculo. Intenta de nuevo en unos minutos.';
const odooUnavailableError = () => Object.assign(new Error(ODOO_LINK_UNAVAILABLE), { status: 503 });

const validateUserPayload = async (payload, userId = null, existingUser = null) => {
  if (!payload.firstName) return 'El nombre es requerido';
  if (!payload.lastName) return 'El apellido es requerido';
  if (!payload.email) return 'El correo es requerido';
  if (!payload.username) return 'El username es requerido';
  if (!['admin', 'conductor', 'vendedor'].includes(payload.role)) return 'Solo se permiten usuarios admin, vendedor o conductor';

  const formatError = validateIdentityFormat(payload, existingUser);
  if (formatError) return formatError;

  if (await userModel.emailExists(payload.email, userId)) {
    return 'Ya existe un usuario con ese correo';
  }

  if (await userModel.usernameExists(payload.username, userId)) {
    return 'Ya existe un usuario con ese username';
  }

  // Unicidad cruzada: un username no puede ser el correo de otra cuenta y viceversa.
  const emailChanged = !existingUser || payload.email !== String(existingUser.email || '').toLowerCase();
  const usernameChanged = !existingUser || payload.username !== String(existingUser.username || '').toLowerCase();
  if (emailChanged && await userModel.identifierInUse(payload.email, userId)) {
    return 'Ese correo ya se usa como username de otra cuenta';
  }
  if (usernameChanged && await userModel.identifierInUse(payload.username, userId)) {
    return 'Ese username ya se usa como correo de otra cuenta';
  }

  if (payload.role === 'conductor') {
    if (!payload.driverId) return 'Debes asignar un conductor a este usuario';
    const driver = await driverModel.getDriverById(payload.driverId);
    if (!driver) return 'El conductor asignado no existe';
    if (await userModel.driverUserExists(payload.driverId, userId)) {
      return 'Ese conductor ya tiene una cuenta de usuario';
    }
  }

  if (payload.role === 'vendedor' || (payload.role === 'admin' && payload.odooUserId)) {
    if (payload.role === 'vendedor' && !payload.odooUserId) return 'Debes vincular esta cuenta con un vendedor de Odoo';
    // Si el vínculo no cambió, no hace falta consultar Odoo (la cuenta se puede editar aunque Odoo esté caído).
    const unchanged = existingUser && Number(existingUser.odoo_user_id) === Number(payload.odooUserId);
    if (!unchanged) {
      let odooCatalog;
      try {
        odooCatalog = await odooService.getForecastCatalog();
      } catch (error) {
        console.error('Odoo no disponible al validar usuario:', error.message);
        throw odooUnavailableError();
      }
      if (!odooCatalog.sellers.some((seller) => seller.id === payload.odooUserId)) return 'El vendedor seleccionado no existe o ya no está activo en Odoo';
    }
    if (await userModel.odooUserExists(payload.odooUserId, userId)) return 'Ese vendedor de Odoo ya tiene una cuenta';
  }

  return null;
};

export const userController = {
  async listOdooSellers(req, res) {
    try {
      const [catalog, accounts] = await Promise.all([odooService.getForecastCatalog(), userModel.listOdooLinkedUsers()]);
      const accountByOdooId = new Map(accounts.map((account) => [Number(account.odoo_user_id), account]));
      res.json({
        odooSellers: catalog.sellers.map((seller) => {
          const account = accountByOdooId.get(Number(seller.id));
          return {
            ...seller,
            hasAccount: Boolean(account),
            accountUserId: account?.id || null,
            accountName: account ? `${account.first_name || ''} ${account.last_name || ''}`.trim() : null
          };
        })
      });
    } catch (error) {
      console.error('Error consultando vendedores de Odoo:', error.message);
      res.status(503).json({ message: ODOO_LINK_UNAVAILABLE });
    }
  },


  async listUsers(req, res) {
    try {
      const users = await userModel.listUsers();
      res.json({ users: users.map(formatUser) });
    } catch (error) {
      console.error('Error listando usuarios:', error);
      res.status(500).json({ message: 'Error al obtener usuarios' });
    }
  },

  async getUserById(req, res) {
    try {
      const user = await userModel.findById(req.params.id);
      if (!user) {
        return res.status(404).json({ message: 'Usuario no encontrado' });
      }

      res.json({ user: formatUser(user) });
    } catch (error) {
      console.error('Error obteniendo usuario:', error);
      res.status(500).json({ message: 'Error al obtener usuario' });
    }
  },

  async createUser(req, res) {
    try {
      const payload = buildUserPayload(req.body);
      if (!payload.password || payload.password.length < 8) {
        return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres' });
      }

      const authorizationError = checkUserManagementAuthorization({ editor: req.authUser, payload })
        || checkOdooLinkAuthorization({ editor: req.authUser, payload });
      if (authorizationError) {
        return res.status(403).json({ message: authorizationError });
      }

      const validationError = await validateUserPayload(payload);
      if (validationError) {
        return res.status(400).json({ message: validationError });
      }

      const hashedPassword = await bcrypt.hash(payload.password, 10);
      const user = await userModel.create({
        email: payload.email,
        username: payload.username,
        firstName: payload.firstName,
        lastName: payload.lastName,
        hashedPassword,
        role: payload.role,
        driverId: payload.role === 'conductor' ? payload.driverId : null,
        odooUserId: ['admin', 'vendedor'].includes(payload.role) ? payload.odooUserId : null,
        permissions: payload.role === 'admin' ? payload.permissions : []
      });

      auditUser(res, { title: `Usuario creado: ${user.username}`, user, payload });
      res.status(201).json({
        message: 'Usuario creado correctamente',
        user: formatUser(user)
      });
    } catch (error) {
      console.error('Error creando usuario:', error);
      if (error.status === 503) return res.status(503).json({ message: error.message });
      res.status(500).json({ message: 'Error al crear usuario' });
    }
  },

  async updateUser(req, res) {
    try {
      const { id } = req.params;
      const existingUser = await userModel.findById(id);

      if (!existingUser) {
        return res.status(404).json({ message: 'Usuario no encontrado' });
      }

      const payload = buildUserPayload(req.body);
      if (isSuperuser(existingUser)) {
        const identityChanged = payload.role !== 'admin'
          || payload.email !== existingUser.email
          || payload.username !== existingUser.username
          || payload.firstName !== existingUser.first_name
          || payload.lastName !== existingUser.last_name
          || Boolean(payload.password);
        if (identityChanged) return res.status(403).json({ message: 'En la cuenta principal sólo se puede modificar el vínculo comercial con Odoo' });
      }
      // Aplica también cuando la cuenta editada es la principal.
      const linkError = checkOdooLinkAuthorization({ editor: req.authUser, target: existingUser, payload })
        || checkLinkedAccountAuthorization({ editor: req.authUser, target: existingUser, payload });
      if (linkError) return res.status(403).json({ message: linkError });
      if (!isSuperuser(existingUser)) {
        const authorizationError = checkUserManagementAuthorization({ editor: req.authUser, target: existingUser, payload });
        if (authorizationError) {
          return res.status(403).json({ message: authorizationError });
        }
      }
      const validationError = await validateUserPayload(payload, id, existingUser);
      if (validationError) {
        return res.status(400).json({ message: validationError });
      }

      let hashedPassword = null;
      if (payload.password) {
        if (payload.password.length < 8) {
          return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres' });
        }
        hashedPassword = await bcrypt.hash(payload.password, 10);
      }

      const updatedUser = await userModel.update(id, {
        email: payload.email,
        username: payload.username,
        firstName: payload.firstName,
        lastName: payload.lastName,
        role: payload.role,
        driverId: payload.role === 'conductor' ? payload.driverId : null,
        odooUserId: ['admin', 'vendedor'].includes(payload.role) ? payload.odooUserId : null,
        hashedPassword,
        permissions: isSuperuser(existingUser) ? (existingUser.permissions || []) : (payload.role === 'admin' ? payload.permissions : [])
      });

      auditUser(res, { title: `Usuario actualizado: ${updatedUser.username}`, user: updatedUser, previousOdooId: existingUser.odoo_user_id, payload, target: existingUser });
      res.json({
        message: 'Usuario actualizado correctamente',
        user: formatUser(updatedUser)
      });
    } catch (error) {
      console.error('Error actualizando usuario:', error);
      if (error.status === 503) return res.status(503).json({ message: error.message });
      res.status(500).json({ message: 'Error al actualizar usuario' });
    }
  },

  async deleteUser(req, res) {
    try {
      const user = await userModel.findById(req.params.id);
      if (!user) return res.status(404).json({ message: 'Usuario no encontrado' });
      if (isSuperuser(user)) return res.status(403).json({ message: 'El superusuario principal no puede ser eliminado' });
      if (String(user.id) === String(req.user.id)) return res.status(400).json({ message: 'No puedes eliminar tu propia cuenta' });
      const deleteError = checkUserDeleteAuthorization({ editor: req.authUser, target: user })
        || checkLinkedDeleteAuthorization({ editor: req.authUser, target: user });
      if (deleteError) return res.status(403).json({ message: deleteError });
      await userModel.softDelete(user.id);
      res.json({ message: 'Usuario eliminado correctamente', deletedUser: { id: user.id, username: user.username, name: `${user.first_name || ''} ${user.last_name || ''}`.trim() } });
    } catch (error) {
      console.error('Error eliminando usuario:', error);
      res.status(500).json({ message: 'Error al eliminar usuario' });
    }
  }
};
