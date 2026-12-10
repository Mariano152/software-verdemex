// Tokens de descarga de corta duración (15 min) para URLs que no pueden enviar
// el encabezado Authorization (p. ej. <img src>). Nunca se pone el token de
// sesión en una URL.

const API_URL = import.meta.env.VITE_API_URL || '/api';
// Se renueva antes de que expire en el servidor (15 min).
const REFRESH_AFTER_MS = 10 * 60 * 1000;
// Con forceRefresh no se pide otro token si el actual se obtuvo hace menos de esto
// (evita una ráfaga de peticiones cuando fallan varias imágenes a la vez).
const MIN_FORCE_REFRESH_MS = 30 * 1000;

let cache = { sessionToken: null, token: null, fetchedAt: 0, pending: null };

const getSessionToken = () => localStorage.getItem('authToken');

/** Encabezados para descargar con fetch usando la sesión actual. */
export const authorizedFileHeaders = () => {
  const token = getSessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/** Descarga un archivo protegido con fetch (Authorization en encabezado). */
export const fetchAuthorizedFile = (url) => fetch(url, { headers: authorizedFileHeaders() });

/**
 * Obtiene (y guarda en memoria) un token de descarga válido para la sesión actual.
 * Devuelve null si no hay sesión o si la petición falla.
 * Con { forceRefresh: true } pide un token nuevo aunque el guardado parezca vigente
 * (p. ej. cuando el servidor rechazó la URL de una imagen).
 */
export const getDownloadToken = async ({ forceRefresh = false } = {}) => {
  const sessionToken = getSessionToken();
  if (!sessionToken) return null;

  const age = Date.now() - cache.fetchedAt;
  const isFresh = cache.sessionToken === sessionToken
    && cache.token
    && age < (forceRefresh ? MIN_FORCE_REFRESH_MS : REFRESH_AFTER_MS);
  if (isFresh) return cache.token;
  if (cache.pending && cache.sessionToken === sessionToken) return cache.pending;

  cache = { sessionToken, token: null, fetchedAt: 0, pending: null };
  const pending = fetch(`${API_URL}/auth/download-token`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sessionToken}` }
  })
    .then(async (response) => {
      if (!response.ok) return null;
      const data = await response.json().catch(() => ({}));
      return typeof data.token === 'string' ? data.token : null;
    })
    .catch(() => null)
    .then((token) => {
      if (cache.sessionToken === sessionToken) {
        cache = { sessionToken, token, fetchedAt: token ? Date.now() : 0, pending: null };
      }
      return token;
    });

  cache.pending = pending;
  return pending;
};

/** Construye la URL de descarga con el token de descarga (no el de sesión). */
export const buildDownloadUrl = (url, downloadToken, { inline = false } = {}) => {
  if (!url || !downloadToken) return '';
  const separator = url.includes('?') ? '&' : '?';
  const inlineFlag = inline ? '&inline=1' : '';
  return `${url}${separator}downloadToken=${encodeURIComponent(downloadToken)}${inlineFlag}`;
};

export const DOWNLOAD_TOKEN_REFRESH_MS = REFRESH_AFTER_MS;
