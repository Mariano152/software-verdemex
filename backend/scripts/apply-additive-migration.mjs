// Aplica UNA migración aditiva (solo CREATE TABLE/INDEX IF NOT EXISTS) en una transacción.
// Uso:  node scripts/apply-additive-migration.mjs [--dry-run] src/migrations/041_forecast_unlocks.sql
// --dry-run valida el archivo sin conectarse a la base de datos.
// Nunca ejecuta DROP/DELETE/UPDATE/ALTER/TRUNCATE: el validador los rechaza antes de conectar.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAdditiveMigration, validateMigrationFileName } from '../src/utils/additiveMigration.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const target = args.find((arg) => !arg.startsWith('--'));
const fail = (message) => { console.error(`✖ ${message}`); process.exit(1); };

if (!target) fail('Indica el archivo: node scripts/apply-additive-migration.mjs src/migrations/041_nombre.sql');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'src', 'migrations');
const filePath = path.resolve(root, target);
if (path.dirname(filePath) !== migrationsDir) fail('El archivo debe estar dentro de backend/src/migrations/');
const nameError = validateMigrationFileName(path.basename(filePath));
if (nameError) fail(nameError);
if (!fs.existsSync(filePath)) fail('El archivo no existe');

const { ok, statements, errors } = validateAdditiveMigration(fs.readFileSync(filePath, 'utf8'));
if (!ok) fail(`Migración rechazada (no es puramente aditiva):\n  - ${errors.join('\n  - ')}`);
console.log(`✔ Validada: ${statements.length} sentencias aditivas en ${path.basename(filePath)}`);
statements.forEach((statement) => console.log(`   · ${statement.slice(0, 90)}${statement.length > 90 ? '…' : ''}`));
if (dryRun) { console.log('Modo --dry-run: no se conectó a la base de datos.'); process.exit(0); }

const { default: pool } = await import('../src/config/database.js');
const client = await pool.connect();
try {
  await client.query('BEGIN');
  for (const statement of statements) await client.query(statement);
  await client.query('COMMIT');
  console.log('✔ Migración aplicada correctamente (transacción confirmada).');
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error(`✖ Falló y se revirtió por completo: ${error.message}`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
