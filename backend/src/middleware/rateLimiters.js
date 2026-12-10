import jwt from 'jsonwebtoken';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { JWT_ALGORITHM, JWT_SECRET } from '../config/jwt.js';
import { getLoginAccountLimit, LOGIN_ACCOUNT_BLOCKED_BODY } from '../utils/loginFailureTracker.js';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;
const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const clientIpKey = (req) => ipKeyGenerator(req.ip || req.socket?.remoteAddress || 'desconocida');

/** Identificador de login normalizado (usuario/correo en minúsculas). */
// Se resuelve EXACTAMENTE igual que authController.login: identifier || username || email.
export const normalizeLoginIdentifier = (body = {}) => {
  const value = body?.identifier || body?.username || body?.email;
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 200) : '';
};

/** Llave del limitador de login: IP + cuenta, para que los errores de una persona solo bloqueen esa cuenta. */
export const loginKey = (req) => `${clientIpKey(req)}|${normalizeLoginIdentifier(req.body)}`;

/**
 * Llave del limitador general: el id del usuario cuando trae un token de sesión
 * válido (muchos usuarios pueden compartir IP detrás del proxy), o la IP.
 */
export const apiKey = (req) => {
  const header = req.headers?.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(header.slice(7).trim(), JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
      if (decoded?.id && !decoded.purpose) return `user:${decoded.id}`;
    } catch {
      // token inválido: se usa la IP
    }
  }
  return `ip:${clientIpKey(req)}`;
};

const loginMessage = 'Demasiados intentos de inicio de sesión. Espera 15 minutos e inténtalo de nuevo.';

/**
 * Fuerza bruta sobre una cuenta: 10 intentos fallidos / 15 min por IP + cuenta.
 * Los inicios de sesión correctos no cuentan.
 */
export const loginLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: loginKey,
  message: { error: loginMessage, message: loginMessage }
});

/**
 * Fuerza bruta distribuida o con X-Forwarded-For falsificado: limita los fallos
 * por cuenta sin importar la IP (100 / hora por defecto, LOGIN_ACCOUNT_RATE_LIMIT).
 * Los inicios correctos no cuentan. Mismo cuerpo 429 que el contador por id de usuario.
 */
export const loginAccountLimiter = rateLimit({
  windowMs: ONE_HOUR,
  limit: getLoginAccountLimit(),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `cuenta:${normalizeLoginIdentifier(req.body)}`,
  skip: (req) => !normalizeLoginIdentifier(req.body),
  message: { ...LOGIN_ACCOUNT_BLOCKED_BODY }
});

/** Límite más amplio por IP para frenar el barrido de muchas cuentas. */
export const loginIpLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: parsePositiveInt(process.env.LOGIN_IP_RATE_LIMIT, 100),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: clientIpKey,
  message: { error: loginMessage, message: loginMessage }
});

const apiMessage = 'Demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.';

/**
 * Límite general para /api, por usuario autenticado (o por IP si no hay sesión).
 * Configurable con API_RATE_LIMIT. No cuenta las peticiones OPTIONS (preflight CORS).
 */
export const apiLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: parsePositiveInt(process.env.API_RATE_LIMIT, 3000),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: apiKey,
  skip: (req) => req.method === 'OPTIONS',
  message: { error: apiMessage, message: apiMessage }
});

const forecastReadMessage = 'Estás consultando el forecast muy seguido. Espera un minuto e inténtalo de nuevo.';
/**
 * Tablero de Forecast (consulta pesada a Odoo): 60 lecturas por minuto por usuario
 * (FORECAST_READ_RATE_LIMIT para ajustarlo).
 */
export const forecastReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: parsePositiveInt(process.env.FORECAST_READ_RATE_LIMIT, 60),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: apiKey,
  message: { error: forecastReadMessage, message: forecastReadMessage }
});
