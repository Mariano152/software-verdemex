import jwt from 'jsonwebtoken';
import { JWT_ALGORITHM, JWT_SECRET } from '../config/jwt.js';

// Lógica pura de tokens (sin acceso a BD) usada por middleware/auth.js.

export const DOWNLOAD_TOKEN_PURPOSE = 'download';
export const DOWNLOAD_TOKEN_EXPIRY = '15m';

// El token por query (downloadToken) solo se acepta en descargas GET,
// porque <img>/<a> no pueden enviar el encabezado Authorization.
// Ruta completa: /api/<módulo>/<al menos un segmento>/download|signature-download
// (p. ej. /api/vehicles/download no cuenta).
const DOWNLOAD_PATH_PATTERN = /^\/api\/[^/]+\/[^?#]+\/(download|signature-download)\/?$/;
export const isDownloadRequest = (req) => {
  if (req.method !== 'GET') return false;
  const fullPath = String(req.originalUrl || req.url || '').split('?')[0];
  return DOWNLOAD_PATH_PATTERN.test(fullPath);
};

export const verifyJwt = (token) => jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] });

/**
 * Firma un token de corta duración que SOLO sirve para descargar archivos
 * por query string (?downloadToken=...). No sirve como sesión.
 */
export const signDownloadToken = (user) => jwt.sign(
  {
    id: user.id,
    role: user.role,
    driverId: user.driverId ?? user.driver_id ?? null,
    purpose: DOWNLOAD_TOKEN_PURPOSE
  },
  JWT_SECRET,
  { expiresIn: DOWNLOAD_TOKEN_EXPIRY, algorithm: JWT_ALGORITHM }
);

/**
 * Decide qué token usar y si es válido para la petición.
 * - Encabezado Authorization: solo tokens de sesión (sin `purpose`).
 * - Query downloadToken: solo en GET de descarga y solo tokens purpose='download'.
 * Devuelve { user } o { status, error }.
 */
export const authenticateRequest = (req, verify = verifyJwt) => {
  const authHeader = req.headers?.authorization;
  const headerToken = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const rawQueryToken = !headerToken && isDownloadRequest(req) ? req.query?.downloadToken : null;
  const queryToken = typeof rawQueryToken === 'string' && rawQueryToken ? rawQueryToken : null;

  if (!headerToken && !queryToken) {
    return { status: 401, error: 'Sesión no iniciada' };
  }

  let decoded;
  try {
    decoded = verify(headerToken || queryToken);
  } catch {
    // 401 (no 403): el frontend trata el 401 como sesión expirada y cierra la sesión.
    return { status: 401, error: 'Tu sesión expiró o no es válida. Inicia sesión de nuevo.' };
  }

  if (headerToken && decoded?.purpose) {
    return { status: 403, error: 'Token no válido para esta operación' };
  }
  if (queryToken && decoded?.purpose !== DOWNLOAD_TOKEN_PURPOSE) {
    return { status: 403, error: 'Enlace de descarga no válido' };
  }

  return { user: decoded };
};

