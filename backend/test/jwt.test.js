import test from 'node:test';
import assert from 'node:assert/strict';

// Secreto solo para pruebas (nunca se lee backend/.env).
process.env.JWT_SECRET = 'secreto-de-prueba-con-mas-de-32-caracteres!!';
const { resolveJwtSecret, JWT_SECRET, MIN_JWT_SECRET_LENGTH, JWT_ALGORITHM } = await import('../src/config/jwt.js');

test('resolveJwtSecret lanza un error si falta el secreto', () => {
  assert.throws(() => resolveJwtSecret({}), /JWT_SECRET no está configurado/);
  assert.throws(() => resolveJwtSecret({ JWT_SECRET: '' }), /JWT_SECRET no está configurado/);
  assert.throws(() => resolveJwtSecret(null), /JWT_SECRET no está configurado/);
});

test('resolveJwtSecret exige un secreto largo', () => {
  assert.throws(() => resolveJwtSecret({ JWT_SECRET: 'corto' }), /al menos 32 caracteres/);
  const exact = 'a'.repeat(MIN_JWT_SECRET_LENGTH);
  assert.equal(resolveJwtSecret({ JWT_SECRET: exact }), exact);
});

test('el módulo usa el secreto del entorno y HS256', () => {
  assert.equal(JWT_SECRET, process.env.JWT_SECRET);
  assert.equal(JWT_ALGORITHM, 'HS256');
});

test('importar el módulo sin JWT_SECRET falla al arrancar', async () => {
  const { spawnSync } = await import('node:child_process');
  const moduleUrl = new URL('../src/config/jwt.js', import.meta.url).href;
  const env = { ...process.env };
  delete env.JWT_SECRET;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(moduleUrl)})`], {
    env,
    // Carpeta sin .env: el módulo no debe depender de dotenv.
    cwd: new URL('.', import.meta.url),
    encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_SECRET no está configurado/);
});
