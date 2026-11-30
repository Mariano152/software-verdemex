import jwt from 'jsonwebtoken';
import { userModel } from '../models/userModel.js';
import { isSuperuser } from '../config/permissions.js';

export const verifyToken = (req, res, next) => {
  const authHeaderToken = req.headers.authorization?.split(' ')[1];
  const downloadQueryToken = req.path.includes('/download')
    ? req.query?.downloadToken
    : null;
  const token = authHeaderToken || downloadQueryToken;

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
};

export const optionalAuth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
      req.user = decoded;
    } catch (error) {
      console.log('Token inválido, continuando sin autenticación');
    }
  }

  next();
};

export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }

  next();
};

export const requirePermission = (...permissions) => async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
    const user = await userModel.findById(req.user.id);
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.authUser = user;
    if (isSuperuser(user)) return next();
    if (user.role !== 'admin' || !Array.isArray(user.permissions) || !permissions.some((permission) => user.permissions.includes(permission))) {
      return res.status(403).json({ error: 'Insufficient permissions', permissions });
    }
    next();
  } catch (error) {
    next(error);
  }
};

export const requireForecastAccess = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
    const user = await userModel.findById(req.user.id);
    if (!user || !['admin', 'vendedor'].includes(user.role)) return res.status(403).json({ error: 'Insufficient permissions' });
    if (user.role === 'admin' && !isSuperuser(user) && (!Array.isArray(user.permissions) || !user.permissions.includes('forecast.view'))) {
      return res.status(403).json({ error: 'No tienes permiso para acceder al módulo de Forecast' });
    }
    if (user.role === 'vendedor' && !user.odoo_user_id) return res.status(403).json({ error: 'La cuenta no está vinculada con un vendedor de Odoo' });
    req.authUser = user;
    next();
  } catch (error) { next(error); }
};
