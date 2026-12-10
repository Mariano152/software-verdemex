// Cliente HTTP compartido para la API de Verdemex.
// - Usa VITE_API_URL (por defecto '/api').
// - Agrega Authorization: Bearer <token de sesión> desde localStorage.
// - Envía JSON cuando el cuerpo es un objeto; FormData se envía tal cual
//   (el navegador define el Content-Type multipart con su boundary).
// - Lanza ApiError con un mensaje amigable en español y el status HTTP.
// - Ante un 401 limpia la sesión guardada y emite el evento 'auth:expired'
//   (AuthProvider lo escucha y cierra la sesión).
// Las descargas con token temporal siguen en lib/downloadToken.js.

export const API_URL = import.meta.env.VITE_API_URL || '/api';

export const AUTH_TOKEN_KEY = 'authToken';
export const AUTH_USER_KEY = 'user';
export const AUTH_EXPIRED_EVENT = 'auth:expired';

const NETWORK_ERROR_MESSAGE = 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
const DEFAULT_ERROR_MESSAGE = 'No se pudo completar la operación. Inténtalo de nuevo.';

const STATUS_MESSAGES = {
  401: 'Tu sesión expiró. Inicia sesión de nuevo.',
  403: 'No tienes permiso para realizar esta acción.',
  404: 'No se encontró la información solicitada.',
  413: 'El archivo es demasiado grande.',
  429: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.'
};

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export const getAuthToken = () => localStorage.getItem(AUTH_TOKEN_KEY);

export const clearAuthStorage = () => {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
};

export const notifyAuthExpired = () => {
  clearAuthStorage();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
};

// Errores cuyo texto genérico es más útil que el fallbackMessage de cada llamada.
const PREFER_STATUS_MESSAGE = new Set([403, 413, 429]);

// "https://...", "http://...", "//dominio" u otro esquema ("javascript:", "data:"...).
const ABSOLUTE_URL_PATTERN = /^(?:[a-z][a-z\d+.-]*:|\/\/|\\\\)/i;

// Solo se aceptan URLs absolutas hacia la propia API o el mismo origen de la app,
// para no enviar nunca el token de sesión a un dominio ajeno.
const isTrustedAbsoluteUrl = (url) => {
  try {
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const target = new URL(url, appOrigin);
    const apiOrigin = new URL(API_URL, appOrigin).origin;
    return (target.protocol === 'https:' || target.protocol === 'http:')
      && (target.origin === apiOrigin || target.origin === appOrigin);
  } catch {
    return false;
  }
};

const buildUrl = (path) => {
  if (ABSOLUTE_URL_PATTERN.test(path)) {
    if (!isTrustedAbsoluteUrl(path)) {
      throw new ApiError(DEFAULT_ERROR_MESSAGE, 0);
    }
    return path;
  }
  return `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
};

const isRawBody = (body) => (
  typeof body === 'string'
  || (typeof FormData !== 'undefined' && body instanceof FormData)
  || (typeof Blob !== 'undefined' && body instanceof Blob)
  || (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams)
);

const pickMessage = (data, keys) => {
  if (!data || typeof data !== 'object') return '';
  for (const key of keys) {
    if (typeof data[key] === 'string' && data[key].trim()) return data[key];
  }
  return '';
};

/**
 * Realiza una petición a la API y devuelve el JSON de la respuesta ({} si no hay cuerpo).
 *
 * @param {string} path Ruta relativa a la API (p. ej. '/users') o URL absoluta de la propia API o del mismo origen.
 * @param {object} [options]
 * @param {string} [options.method='GET']
 * @param {*} [options.body] Objeto (se envía como JSON), FormData, string o Blob.
 * @param {object} [options.headers] Encabezados adicionales.
 * @param {string} [options.fallbackMessage] Mensaje si el servidor no envía uno.
 * @param {string[]} [options.errorKeys=['message','error']] Campos del cuerpo de error a mostrar, en orden.
 * @param {boolean} [options.auth=true] Agrega el token y maneja el 401 como sesión expirada.
 */
export const apiRequest = async (path, {
  method = 'GET',
  body,
  headers = {},
  fallbackMessage,
  errorKeys = ['message', 'error'],
  auth = true,
  ...fetchOptions
} = {}) => {
  // Se valida la URL antes de adjuntar el token (rechaza dominios ajenos).
  const url = buildUrl(path);
  const finalHeaders = { ...headers };

  if (auth) {
    const token = getAuthToken();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
  }

  let finalBody = body;
  if (body !== undefined && body !== null && !isRawBody(body)) {
    finalBody = JSON.stringify(body);
    finalHeaders['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      method,
      headers: finalHeaders,
      body: finalBody
    });
  } catch {
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && auth) {
      notifyAuthExpired();
      throw new ApiError(STATUS_MESSAGES[401], 401, data);
    }

    const statusMessage = STATUS_MESSAGES[response.status];
    const message = pickMessage(data, errorKeys)
      || (PREFER_STATUS_MESSAGE.has(response.status) ? statusMessage : '')
      || fallbackMessage
      || statusMessage
      || DEFAULT_ERROR_MESSAGE;
    throw new ApiError(message, response.status, data);
  }

  return data;
};
