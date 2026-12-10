// Validador puro (sin base de datos) para migraciones ADITIVAS.
// Solo permite crear tablas e índices nuevos con IF NOT EXISTS. Rechaza todo lo demás
// (DROP, DELETE, UPDATE, TRUNCATE, ALTER, INSERT, GRANT, funciones, bloques DO, etc.).

export const MIN_ADDITIVE_MIGRATION_NUMBER = 41;
export const MIGRATION_FILE_PATTERN = /^(\d{3})_[a-z0-9_]+\.sql$/;

const FORBIDDEN_WORDS = /\b(DROP|DELETE|UPDATE|TRUNCATE|ALTER|INSERT|GRANT|REVOKE|COPY|EXECUTE|DO|CALL|VACUUM|REINDEX|CLUSTER|COMMENT|RENAME|REPLACE|SET|LOCK|MERGE|FUNCTION|TRIGGER|PROCEDURE|RULE|POLICY|OWNER|DISABLE|ENABLE)\b/;
// Acciones referenciales de una llave foránea: no son sentencias, solo describen la relación.
const REFERENTIAL_ACTIONS = /\bON\s+(DELETE|UPDATE)\s+(CASCADE|SET\s+NULL|SET\s+DEFAULT|RESTRICT|NO\s+ACTION)\b/g;

const stripComments = (sql) => sql
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/--[^\n]*/g, ' ');

export const validateMigrationFileName = (fileName) => {
  const match = MIGRATION_FILE_PATTERN.exec(String(fileName || ''));
  if (!match) return 'El nombre debe ser NNN_descripcion.sql (minúsculas, números y guiones bajos)';
  if (Number.parseInt(match[1], 10) < MIN_ADDITIVE_MIGRATION_NUMBER) {
    return `Solo se permiten migraciones ${String(MIN_ADDITIVE_MIGRATION_NUMBER).padStart(3, '0')} o posteriores; las anteriores ya fueron aplicadas`;
  }
  return null;
};

// Devuelve { ok, statements, errors }. `statements` son las sentencias a ejecutar (sin BEGIN/COMMIT).
export const validateAdditiveMigration = (sqlText) => {
  const errors = [];
  const statements = [];
  const cleaned = stripComments(String(sqlText || ''));
  if (cleaned.includes('$$')) errors.push('No se permiten bloques con $$ (funciones o DO)');
  if (/'[^']*;[^']*'/.test(cleaned)) errors.push('No se permiten textos con ";" dentro (ambiguo para validar)');

  const parts = cleaned.split(';').map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (parts.length === 0) errors.push('El archivo no contiene sentencias');

  for (const part of parts) {
    const upper = part.toUpperCase();
    if (upper === 'BEGIN' || upper === 'COMMIT') continue;
    const isTable = /^CREATE TABLE IF NOT EXISTS (PUBLIC\.)?[A-Z_][A-Z0-9_]* \(/.test(upper);
    const isIndex = /^CREATE (UNIQUE )?INDEX IF NOT EXISTS [A-Z_][A-Z0-9_]* ON (PUBLIC\.)?[A-Z_][A-Z0-9_]* ?(USING [A-Z]+ )?\(/.test(upper);
    if (!isTable && !isIndex) {
      errors.push(`Sentencia no permitida: "${part.slice(0, 80)}"`);
      continue;
    }
    const withoutActions = upper.replace(REFERENTIAL_ACTIONS, ' ');
    const forbidden = FORBIDDEN_WORDS.exec(withoutActions);
    if (forbidden) {
      errors.push(`Palabra no permitida "${forbidden[1]}" en: "${part.slice(0, 80)}"`);
      continue;
    }
    statements.push(part);
  }
  return { ok: errors.length === 0, statements, errors };
};
