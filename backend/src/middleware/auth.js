import { userModel } from '../models/userModel.js';
import { isSuperuser } from '../config/permissions.js';
import { authenticateRequest, verifyJwt } from './tokenAuth.js';
import { forecastAccess } from '../utils/forecastRules.js';

export {
  DOWNLOAD_TOKEN_EXPIRY,
  DOWNLOAD_TOKEN_PURPOSE,
  authenticateRequest,
  isDownloadRequest,
  signDownloadToken
} from './tokenAuth.js';

const NO_SESSION = 'Sesión no iniciada';
const NO_PERMISSION = 'No tienes permiso para realizar esta acción.';
const USER_NOT_FOUND = 'Usuario no encontrado';
const deny = (res, status, text, extra = {}) => res.status(status).json({ error: text, message: text, ...extra });

export const verifyToken = (req, res, next) => {
  const result = authenticateRequest(req);
  if (!result.user) {
    return res.status(result.status).json({ error: result.error, message: result.error });
  }
  req.user = result.user;
  next();
};

export const optionalAuth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (token) {
    try {
      const decoded = verifyJwt(token);
      if (!decoded?.purpose) req.user = decoded;
    } catch (error) {
      console.log('Token inválido, continuando sin autenticación');
    }
  }

  next();
};

export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return deny(res, 401, NO_SESSION);
  }

  if (!allowedRoles.includes(req.user.role)) {
    return deny(res, 403, NO_PERMISSION);
  }

  next();
};

export const userHasAnyPermission = (user, permissions) => isSuperuser(user)
  || (user?.role === 'admin' && Array.isArray(user.permissions)
    && permissions.some((permission) => user.permissions.includes(permission)));

export const requirePermission = (...permissions) => async (req, res, next) => {
  try {
    if (!req.user) return deny(res, 401, NO_SESSION);
    const user = await userModel.findById(req.user.id);
    if (!user) return deny(res, 401, USER_NOT_FOUND);
    req.authUser = user;
    if (!userHasAnyPermission(user, permissions)) {
      return deny(res, 403, NO_PERMISSION, { permissions });
    }
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Conductor activo según la BD (no según los claims del token, que pueden
 * estar desactualizados). Sobrescribe req.user.role/driverId con los valores reales.
 */
export const requireConductor = async (req, res, next) => {
  try {
    if (!req.user) return deny(res, 401, NO_SESSION);
    const user = await userModel.findById(req.user.id);
    if (!user) return deny(res, 401, USER_NOT_FOUND);
    if (user.role !== 'conductor') {
      return res.status(403).json({ error: 'Esta sección es solo para conductores', message: 'Esta sección es solo para conductores' });
    }
    req.authUser = user;
    req.user = { ...req.user, role: user.role, driverId: user.driver_id || null };
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Permite el acceso si el usuario tiene alguno de los permisos, o si es un
 * conductor (según la BD) dueño del recurso: isOwner(req, user) => Promise<boolean>.
 */
export const requirePermissionOrConductorOwner = (permissions, isOwner) => async (req, res, next) => {
  try {
    if (!req.user) return deny(res, 401, NO_SESSION);
    const user = await userModel.findById(req.user.id);
    if (!user) return deny(res, 401, USER_NOT_FOUND);
    req.authUser = user;
    if (userHasAnyPermission(user, permissions)) return next();
    if (user.role === 'conductor' && user.driver_id && await isOwner(req, user)) {
      req.user = { ...req.user, role: user.role, driverId: user.driver_id };
      return next();
    }
    return deny(res, 403, NO_PERMISSION, { permissions });
  } catch (error) {
    next(error);
  }
};

/**
 * Acceso a Forecast: vendedor vinculado a Odoo, admin con forecast.view, o admin vinculado a Odoo
 * (este último sin forecast.view solo ve y captura lo suyo). Deja el alcance en req.forecastAccess.
 */
export const requireForecastAccess = async (req, res, next) => {
  try {
    if (!req.user) return deny(res, 401, NO_SESSION);
    const user = await userModel.findById(req.user.id);
    if (!user || !['admin', 'vendedor'].includes(user.role)) return deny(res, 403, NO_PERMISSION);
    const access = forecastAccess(user);
    if (!access.allowed) {
      const text = user.role === 'vendedor'
        ? 'Tu cuenta no está vinculada con un vendedor de Odoo. Pide a un administrador que la vincule.'
        : 'No tienes permiso para acceder al módulo de Forecast';
      return deny(res, 403, text);
    }
    req.authUser = user;
    req.forecastAccess = access;
    next();
  } catch (error) { next(error); }
};
