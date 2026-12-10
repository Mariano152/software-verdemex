import { useState, useEffect } from 'react';
import { AuthContext } from './AuthContext';
import {
  apiRequest,
  AUTH_EXPIRED_EVENT,
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  clearAuthStorage,
  getAuthToken
} from '../lib/apiClient';

const LOGIN_ERROR_MESSAGE = 'No se pudo iniciar sesión. Revisa tu conexión e inténtalo de nuevo.';
const SESSION_EXPIRED_MESSAGE = 'Tu sesión expiró. Inicia sesión de nuevo.';
const CONNECTING_MESSAGE = 'Conectando con el servidor…';
const SERVER_UNAVAILABLE_MESSAGE = 'No se pudo conectar con el servidor. Inténtalo de nuevo en unos momentos.';
// Reintentos de /auth/verify al abrir la app si el servidor no responde (p. ej. Render
// "despertando"): 3 reintentos en ~20 s antes de mandar al usuario al login.
// 4xx definitivos al verificar la sesión (408 y 429 son temporales y se reintentan).
const isSessionRejected = (status) => status >= 400 && status < 500 && status !== 408 && status !== 429;

const VERIFY_RETRY_DELAYS_MS = [4000, 7000, 9000];


export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authStatusMessage, setAuthStatusMessage] = useState(null);
  const [error, setError] = useState(null);

  // Cualquier petición con 401 (lib/apiClient) limpia la sesión guardada y emite 'auth:expired'.
  useEffect(() => {
    const handleAuthExpired = () => {
      setIsAuthenticated(false);
      setUser(null);
      setError(SESSION_EXPIRED_MESSAGE);
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, []);

  // La sesión se guarda en localStorage, compartido entre pestañas. Si otra pestaña inicia sesión con OTRA
  // cuenta (o la cierra), esta pestaña seguiría mostrando el usuario anterior pero enviando el token nuevo:
  // así se guardaban capturas a nombre de otra persona. Se recarga para mostrar la cuenta real.
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== null && event.key !== AUTH_TOKEN_KEY) return;
      if (event.oldValue === event.newValue) return;
      if (!getAuthToken()) {
        setIsAuthenticated(false);
        setUser(null);
        return;
      }
      window.location.reload();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Verificar token al cargar
  useEffect(() => {
    let cancelled = false;
    let retryTimer = null;
    // Espera entre reintentos; el temporizador se limpia si el proveedor se desmonta.
    const wait = (ms) => new Promise((resolve) => { retryTimer = setTimeout(resolve, ms); });
    const storedToken = getAuthToken();
    // Si mientras tanto el usuario inició o cerró sesión, el resultado de esta verificación
    // ya no aplica (no se toca la sesión nueva), pero sí se termina la carga.
    const tokenChanged = () => getAuthToken() !== storedToken;

    const verifyToken = async () => {
      if (storedToken) {
        for (let attempt = 0; attempt <= VERIFY_RETRY_DELAYS_MS.length; attempt += 1) {
          try {
            // auth:false evita el evento 'auth:expired': un token vencido al abrir la app
            // se descarta en silencio (sin el aviso "Tu sesión expiró").
            const data = await apiRequest('/auth/verify', {
              method: 'POST',
              auth: false,
              headers: { Authorization: `Bearer ${storedToken}` }
            });
            if (cancelled) return;
            if (tokenChanged()) break;
            setUser(data.user);
            setIsAuthenticated(true);
            break;
          } catch (err) {
            if (cancelled) return;
            if (tokenChanged()) break;
            // Un 4xx (401/403 sesión inválida, 404 usuario eliminado, etc.) descarta la sesión de
            // inmediato. Solo se reintenta con 5xx, 408, 429 o errores de red (status 0),
            // p. ej. mientras el servidor de Render arranca.
            if (isSessionRejected(err.status)) {
              clearAuthStorage();
              break;
            }
            if (import.meta.env.DEV) console.error('Error verifying token:', err);
            if (attempt === VERIFY_RETRY_DELAYS_MS.length) {
              setError(SERVER_UNAVAILABLE_MESSAGE);
              break;
            }
            setAuthStatusMessage(CONNECTING_MESSAGE);
            await wait(VERIFY_RETRY_DELAYS_MS[attempt]);
            if (cancelled) return;
            if (tokenChanged()) break;
          }
        }
      }
      setAuthStatusMessage(null);
      setLoadingAuth(false);
    };

    verifyToken();
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, []);

  const login = async (identifier, password) => {
    setError(null);
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: { identifier, password },
        auth: false,
        errorKeys: ['error', 'message'],
        fallbackMessage: LOGIN_ERROR_MESSAGE
      });

      localStorage.setItem(AUTH_TOKEN_KEY, data.token);
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));

      setUser(data.user);
      setIsAuthenticated(true);
      return data.user;
    } catch (err) {
      // Con status: mensaje del servidor (o el genérico). Sin status: fallo de red.
      setError(err.status ? err.message : LOGIN_ERROR_MESSAGE);
      if (!err.status && import.meta.env.DEV) console.error('Login error:', err);
      return null;
    }
  };

  const logout = async () => {
    try {
      if (getAuthToken()) {
        await apiRequest('/auth/logout', { method: 'POST' });
      }
    } catch (err) {
      if (import.meta.env.DEV) console.error('Logout error:', err);
    } finally {
      clearAuthStorage();
      setIsAuthenticated(false);
      setUser(null);
      setError(null);
    }
  };

  const getToken = getAuthToken;

  const value = {
    isAuthenticated,
    user,
    loadingAuth,
    authStatusMessage,
    error,
    login,
    logout,
    getToken,
    clearError: () => setError(null)
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
