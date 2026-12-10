// server.js carga .env (dotenv) antes de importar este módulo.

export const MIN_JWT_SECRET_LENGTH = 32;
export const JWT_ALGORITHM = 'HS256';

/**
 * Valida el secreto JWT. Lanza un error si falta o es demasiado corto.
 * Función pura para poder probarla sin variables de entorno reales.
 */
export const resolveJwtSecret = (env = process.env) => {
  const secret = String(env?.JWT_SECRET || '');
  if (!secret) {
    throw new Error('JWT_SECRET no está configurado. El servidor no puede iniciar sin él.');
  }
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET debe tener al menos ${MIN_JWT_SECRET_LENGTH} caracteres.`);
  }
  return secret;
};

export const JWT_SECRET = resolveJwtSecret(process.env);
export const JWT_EXPIRY = process.env.JWT_EXPIRY || '7d';
