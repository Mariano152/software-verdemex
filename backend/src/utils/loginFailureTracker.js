// Contador en memoria de inicios de sesión fallidos por id de usuario.
// Complementa a los limitadores por identificador (rateLimiters.js): el username
// y el correo de una misma cuenta comparten aquí un solo contador.
// Puro (sin BD): no escribe nada en la base de datos.

const ONE_HOUR = 60 * 60 * 1000;
const MAX_TRACKED_ACCOUNTS = 10000;

export const createLoginFailureTracker = ({
  limit = 100,
  windowMs = ONE_HOUR,
  now = () => Date.now(),
  maxEntries = MAX_TRACKED_ACCOUNTS
} = {}) => {
  const failures = new Map();

  const activeEntry = (key) => {
    const entry = failures.get(key);
    if (!entry) return null;
    if (now() - entry.firstAt >= windowMs) {
      failures.delete(key);
      return null;
    }
    return entry;
  };

  const prune = () => {
    for (const key of failures.keys()) activeEntry(key);
    // Si aún hay demasiadas cuentas, se descartan las más antiguas.
    while (failures.size >= maxEntries) {
      failures.delete(failures.keys().next().value);
    }
  };

  return {
    /** true si la cuenta ya alcanzó el máximo de fallos en la ventana. */
    isBlocked(userId) {
      if (userId === undefined || userId === null) return false;
      const entry = activeEntry(String(userId));
      return Boolean(entry && entry.count >= limit);
    },
    /** Registra un fallo de contraseña para la cuenta. */
    recordFailure(userId) {
      if (userId === undefined || userId === null) return;
      const key = String(userId);
      const entry = activeEntry(key);
      if (entry) {
        entry.count += 1;
        return;
      }
      if (failures.size >= maxEntries) prune();
      failures.set(key, { count: 1, firstAt: now() });
    },
    /** Fallos registrados en la ventana actual (para pruebas y diagnóstico). */
    failureCount(userId) {
      return activeEntry(String(userId))?.count || 0;
    }
  };
};

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

/**
 * Tope por cuenta (sin importar la IP), compartido con loginAccountLimiter.
 * Es alto a propósito: el control principal es el límite por IP + cuenta, y un tope
 * bajo permitiría a cualquiera bloquear una cuenta ajena (p. ej. la principal).
 */
export const DEFAULT_LOGIN_ACCOUNT_LIMIT = 100;
export const getLoginAccountLimit = (env = process.env) =>
  parsePositiveInt(env?.LOGIN_ACCOUNT_RATE_LIMIT, DEFAULT_LOGIN_ACCOUNT_LIMIT);

export const LOGIN_ACCOUNT_BLOCKED_MESSAGE = 'Demasiados intentos para esta cuenta. Inténtalo de nuevo en una hora.';
/** Cuerpo 429 idéntico al de loginAccountLimiter: no revela si la cuenta existe. */
export const LOGIN_ACCOUNT_BLOCKED_BODY = Object.freeze({
  error: LOGIN_ACCOUNT_BLOCKED_MESSAGE,
  message: LOGIN_ACCOUNT_BLOCKED_MESSAGE
});

/** Instancia compartida que usa authController.login (mismo límite que loginAccountLimiter). */
export const loginFailureTracker = createLoginFailureTracker({
  limit: getLoginAccountLimit(),
  windowMs: ONE_HOUR
});
