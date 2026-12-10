import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAdditiveMigration, validateMigrationFileName } from '../src/utils/additiveMigration.js';

const GOOD = `
-- tabla nueva
BEGIN;
CREATE TABLE IF NOT EXISTS public.forecast_unlocks (
  id BIGSERIAL PRIMARY KEY,
  period_id BIGINT NOT NULL REFERENCES public.forecast_periods(id) ON DELETE CASCADE,
  granted_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_unlocks_period ON public.forecast_unlocks(period_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_unlocks ON public.forecast_unlocks(period_id, id);
COMMIT;
`;

test('acepta crear tablas e índices nuevos con IF NOT EXISTS (incluye ON DELETE de llaves foráneas)', () => {
  const result = validateAdditiveMigration(GOOD);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.statements.length, 3);
});

for (const bad of [
  'DROP TABLE public.users;',
  'DELETE FROM public.users;',
  'UPDATE public.users SET role = \'admin\';',
  'TRUNCATE public.vehicles;',
  'ALTER TABLE public.users ADD COLUMN x INT;',
  'INSERT INTO public.users(id) VALUES (1);',
  'CREATE TABLE public.sin_if_not_exists (id INT);',
  'CREATE OR REPLACE FUNCTION f() RETURNS void AS $$ BEGIN END $$ LANGUAGE plpgsql;',
  'DO $$ BEGIN DELETE FROM users; END $$;',
  'GRANT ALL ON public.users TO public;',
  'CREATE TABLE IF NOT EXISTS public.x (id INT DEFAULT (SELECT 1)); DROP TABLE public.y;',
  'CREATE TABLE IF NOT EXISTS public.x (id INT); -- ok\nDELETE FROM public.users;'
]) {
  test(`rechaza: ${bad.slice(0, 50)}`, () => {
    assert.equal(validateAdditiveMigration(bad).ok, false);
  });
}

test('un comentario no oculta una sentencia peligrosa', () => {
  assert.equal(validateAdditiveMigration('/* ok */ DROP TABLE public.users; -- fin').ok, false);
});

test('rechaza archivo vacío', () => {
  assert.equal(validateAdditiveMigration('-- solo comentario').ok, false);
});

test('valida nombres de archivo y bloquea migraciones ya aplicadas', () => {
  assert.equal(validateMigrationFileName('041_forecast_unlocks.sql'), null);
  assert.equal(validateMigrationFileName('050_algo_nuevo.sql'), null);
  assert.ok(validateMigrationFileName('040_create_sales_forecast.sql'));
  assert.ok(validateMigrationFileName('001_init.sql'));
  assert.ok(validateMigrationFileName('../041_x.sql'));
  assert.ok(validateMigrationFileName('041_x.js'));
});
