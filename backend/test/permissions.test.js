import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isReservedSuperuserIdentifier,
  isSuperuser,
  PERMISSIONS,
  sanitizePermissions
} from '../src/config/permissions.js';

test('isSuperuser solo reconoce el correo de la cuenta principal', () => {
  assert.equal(isSuperuser({ email: 'admin@verdemex.local' }), true);
  assert.equal(isSuperuser({ email: '  ADMIN@verdemex.local ' }), true);
  assert.equal(isSuperuser({ email: 'adminverdemex.local' }), true);
  assert.equal(isSuperuser({ email: 'otro@verdemex.local' }), false);
  // El username no otorga privilegios.
  assert.equal(isSuperuser({ username: 'admin@verdemex.local', email: 'x@y.z' }), false);
  assert.equal(isSuperuser(null), false);
  assert.equal(isSuperuser({}), false);
});

test('isReservedSuperuserIdentifier', () => {
  assert.equal(isReservedSuperuserIdentifier('Admin@Verdemex.local'), true);
  assert.equal(isReservedSuperuserIdentifier(''), false);
  assert.equal(isReservedSuperuserIdentifier(undefined), false);
});

test('sanitizePermissions descarta permisos desconocidos y entradas no válidas', () => {
  assert.deepEqual(sanitizePermissions(['dashboard.view', 'hackear.todo', 42, null]), ['dashboard.view']);
  assert.deepEqual(sanitizePermissions('users.manage'), []);
  assert.deepEqual(sanitizePermissions(undefined), []);
});

test('sanitizePermissions agrega el permiso de consulta requerido', () => {
  const result = sanitizePermissions(['vehicles.delete', 'gasoline.manage', 'forecast.manage', 'drivers.rate', 'routes.manage', 'inventory.manage']);
  for (const expected of ['vehicles.view', 'gasoline.view', 'forecast.view', 'drivers.view', 'routes.view', 'inventory.view']) {
    assert.ok(result.includes(expected), `falta ${expected}`);
  }
});

test('sanitizePermissions no duplica permisos', () => {
  const result = sanitizePermissions(['vehicles.view', 'vehicles.edit', 'vehicles.edit']);
  assert.deepEqual([...result].sort(), ['vehicles.edit', 'vehicles.view']);
});

test('todos los permisos conocidos sobreviven la sanitización', () => {
  assert.deepEqual([...sanitizePermissions(PERMISSIONS)].sort(), [...PERMISSIONS].sort());
  assert.equal(new Set(PERMISSIONS).size, PERMISSIONS.length);
});
