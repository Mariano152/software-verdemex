import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkUserDeleteAuthorization,
  checkUserManagementAuthorization,
  validateIdentityFormat
} from '../src/utils/userAccessRules.js';

const superuser = { id: 1, role: 'admin', email: 'admin@verdemex.local', permissions: [] };
const manager = { id: 2, role: 'admin', email: 'jefe@verdemex.mx', permissions: ['users.manage', 'vehicles.view', 'vehicles.edit'] };

test('validateIdentityFormat: correo, username y valores reservados', () => {
  assert.equal(validateIdentityFormat({ email: 'a@b.mx', username: 'ana' }), null);
  assert.equal(validateIdentityFormat({ email: 'sin-arroba', username: 'ana' }), 'Ingresa un correo electrónico válido');
  assert.equal(validateIdentityFormat({ email: 'a@b.mx', username: 'ana@x' }), 'El username no puede contener "@"');
  assert.equal(validateIdentityFormat({ email: 'a@b.mx', username: 'ana maria' }), 'El username no puede contener espacios');
  assert.match(validateIdentityFormat({ email: 'admin@verdemex.local', username: 'ana' }), /reservado/);
  assert.match(validateIdentityFormat({ email: 'a@b.mx', username: 'adminverdemex.local' }), /reservado/);
});

test('validateIdentityFormat acepta valores históricos que no cambian al editar', () => {
  const existing = { email: 'viejo formato', username: 'con espacio' };
  assert.equal(validateIdentityFormat({ email: 'viejo formato', username: 'con espacio' }, existing), null);
  assert.equal(validateIdentityFormat({ email: 'admin@verdemex.local', username: 'x' }, superuser), null);
});

test('checkUserManagementAuthorization: sin editor y superusuario', () => {
  assert.equal(checkUserManagementAuthorization({ editor: null, payload: {} }), 'No autenticado');
  assert.equal(checkUserManagementAuthorization({ editor: superuser, payload: { role: 'admin', permissions: ['users.manage'] } }), null);
});

test('un admin solo otorga permisos que tiene', () => {
  assert.equal(checkUserManagementAuthorization({
    editor: manager, payload: { role: 'admin', permissions: ['vehicles.edit'] }
  }), null);
  assert.match(checkUserManagementAuthorization({
    editor: manager, payload: { role: 'admin', permissions: ['vehicles.delete'] }
  }), /permisos que tú mismo tienes/);
  // Crear un conductor no otorga permisos de admin.
  assert.equal(checkUserManagementAuthorization({
    editor: manager, payload: { role: 'conductor', permissions: ['vehicles.delete'] }
  }), null);
});

test('un admin no cambia su propio rol ni sus permisos', () => {
  const payloadSame = { role: 'admin', permissions: manager.permissions };
  assert.equal(checkUserManagementAuthorization({ editor: manager, target: manager, payload: payloadSame }), null);
  assert.match(checkUserManagementAuthorization({
    editor: manager, target: manager, payload: { role: 'operador', permissions: [] }
  }), /propio rol/);
  assert.match(checkUserManagementAuthorization({
    editor: manager, target: { ...manager, id: '2' }, payload: { role: 'admin', permissions: ['users.manage'] }
  }), /propio rol/);
});

test('un admin no cambia la contraseña de otro admin', () => {
  const otherAdmin = { id: 3, role: 'admin', email: 'b@b.mx', permissions: ['vehicles.view'] };
  assert.match(checkUserManagementAuthorization({
    editor: manager, target: otherAdmin, payload: { role: 'admin', permissions: ['vehicles.view'], password: 'nuevaClave123' }
  }), /contraseña de otro administrador/);
  const operador = { id: 4, role: 'operador', email: 'c@c.mx', permissions: [] };
  assert.equal(checkUserManagementAuthorization({
    editor: manager, target: operador, payload: { role: 'operador', password: 'nuevaClave123' }
  }), null);
});

test('checkUserDeleteAuthorization', () => {
  assert.equal(checkUserDeleteAuthorization({ editor: null, target: manager }), 'No autenticado');
  assert.equal(checkUserDeleteAuthorization({ editor: manager, target: { ...manager } }), 'No puedes eliminar tu propia cuenta');
  assert.equal(checkUserDeleteAuthorization({ editor: superuser, target: superuser }), 'No puedes eliminar tu propia cuenta');
  assert.equal(checkUserDeleteAuthorization({ editor: superuser, target: manager }), null);
  assert.match(checkUserDeleteAuthorization({
    editor: manager, target: { id: 9, role: 'admin', permissions: ['users.manage', 'sales.view'] }
  }), /permisos que tú no tienes/);
  assert.equal(checkUserDeleteAuthorization({
    editor: manager, target: { id: 9, role: 'admin', permissions: ['vehicles.view'] }
  }), null);
  assert.equal(checkUserDeleteAuthorization({ editor: manager, target: { id: 9, role: 'conductor' } }), null);
});

// ---------- H2: el vínculo con Odoo requiere forecast.manage ----------
import { ODOO_LINK_FORBIDDEN, checkOdooLinkAuthorization, effectiveOdooLink } from '../src/utils/userAccessRules.js';

const forecastManager = { id: 3, role: 'admin', email: 'ventas@verdemex.mx', permissions: ['users.manage', 'forecast.manage'] };

test('H2: users.manage sin forecast.manage no puede poner, cambiar ni quitar el vínculo con Odoo', () => {
  // crear un vendedor (exige vínculo)
  assert.equal(checkOdooLinkAuthorization({ editor: manager, payload: { role: 'vendedor', odooUserId: 7 } }), ODOO_LINK_FORBIDDEN);
  // cambiar el de un vendedor
  const seller = { id: 9, role: 'vendedor', odoo_user_id: 7 };
  assert.equal(checkOdooLinkAuthorization({ editor: manager, target: seller, payload: { role: 'vendedor', odooUserId: 8 } }), ODOO_LINK_FORBIDDEN);
  // quitarlo al pasar a operador
  assert.equal(checkOdooLinkAuthorization({ editor: manager, target: seller, payload: { role: 'operador', odooUserId: 7 } }), ODOO_LINK_FORBIDDEN);
  // vincularse a sí mismo
  assert.equal(checkOdooLinkAuthorization({ editor: manager, target: { ...manager, odoo_user_id: null }, payload: { role: 'admin', odooUserId: 7 } }), ODOO_LINK_FORBIDDEN);
  // la cuenta principal como destino
  assert.equal(checkOdooLinkAuthorization({ editor: manager, target: { ...superuser, odoo_user_id: null }, payload: { role: 'admin', odooUserId: 7 } }), ODOO_LINK_FORBIDDEN);
});

test('H2: sin cambio de vínculo se permite editar; forecast.manage y la cuenta principal sí pueden', () => {
  const seller = { id: 9, role: 'vendedor', odoo_user_id: 7 };
  assert.equal(checkOdooLinkAuthorization({ editor: manager, target: seller, payload: { role: 'vendedor', odooUserId: '7' } }), null);
  assert.equal(checkOdooLinkAuthorization({ editor: manager, payload: { role: 'operador', odooUserId: 7 } }), null); // operador no guarda vínculo
  assert.equal(checkOdooLinkAuthorization({ editor: forecastManager, target: seller, payload: { role: 'vendedor', odooUserId: 8 } }), null);
  assert.equal(checkOdooLinkAuthorization({ editor: forecastManager, target: { ...superuser, odoo_user_id: null }, payload: { role: 'admin', odooUserId: 7 } }), null);
  assert.equal(checkOdooLinkAuthorization({ editor: superuser, target: { ...superuser, odoo_user_id: 3 }, payload: { role: 'admin', odooUserId: null } }), null);
  assert.equal(checkOdooLinkAuthorization({ editor: null, payload: {} }), 'No autenticado');
  assert.equal(effectiveOdooLink({ role: 'conductor', odooUserId: 4 }), null);
});

// ---------- F1 / F2: cuentas vinculadas con Odoo ----------
import { LINKED_ACCOUNT_FORBIDDEN, changedAccessFields, checkLinkedAccountAuthorization, checkLinkedDeleteAuthorization } from '../src/utils/userAccessRules.js';

const linkedSeller = { id: 9, role: 'vendedor', email: 'ana@verdemex.mx', username: 'ana', odoo_user_id: 7 };
const sellerPayload = (extra = {}) => ({ role: 'vendedor', email: 'ana@verdemex.mx', username: 'ana', odooUserId: 7, ...extra });

test('F1: users.manage sin forecast.manage no cambia contraseña, correo ni usuario de una cuenta vinculada', () => {
  for (const extra of [{ password: 'NuevaClave123' }, { email: 'otro@x.mx' }, { username: 'ana2' }]) {
    assert.equal(checkLinkedAccountAuthorization({ editor: manager, target: linkedSeller, payload: sellerPayload(extra) }), LINKED_ACCOUNT_FORBIDDEN);
  }
  // vinculada después del cambio (admin que pasa a tener vínculo) también cuenta
  const plainAdmin = { id: 12, role: 'admin', email: 'b@x.mx', username: 'b', odoo_user_id: null };
  assert.equal(checkLinkedAccountAuthorization({ editor: manager, target: plainAdmin, payload: { role: 'admin', email: 'b@x.mx', username: 'b', odooUserId: 5, password: 'x12345678' } }), LINKED_ACCOUNT_FORBIDDEN);
  // nombre u otros datos sí se pueden editar
  assert.equal(checkLinkedAccountAuthorization({ editor: manager, target: linkedSeller, payload: sellerPayload({ firstName: 'Ana María' }) }), null);
  // sin vínculo: no aplica
  assert.equal(checkLinkedAccountAuthorization({ editor: manager, target: { ...linkedSeller, odoo_user_id: null, role: 'operador' }, payload: { role: 'operador', email: 'ana@verdemex.mx', username: 'ana', password: 'x12345678' } }), null);
  // forecast.manage, cuenta principal y la propia cuenta sí pueden
  assert.equal(checkLinkedAccountAuthorization({ editor: forecastManager, target: linkedSeller, payload: sellerPayload({ password: 'x12345678' }) }), null);
  assert.equal(checkLinkedAccountAuthorization({ editor: superuser, target: linkedSeller, payload: sellerPayload({ email: 'z@x.mx' }) }), null);
  assert.equal(checkLinkedAccountAuthorization({ editor: { ...manager, odoo_user_id: 4 }, target: { ...manager, odoo_user_id: 4, username: 'jefe' }, payload: { role: 'admin', email: manager.email, username: 'jefe', odooUserId: 4, password: 'x12345678' } }), null);
});

test('F2: quitar el rol de vendedor o borrar una cuenta vinculada requiere forecast.manage', () => {
  assert.equal(checkLinkedAccountAuthorization({ editor: manager, target: linkedSeller, payload: sellerPayload({ role: 'admin' }) }), LINKED_ACCOUNT_FORBIDDEN);
  assert.equal(checkLinkedAccountAuthorization({ editor: forecastManager, target: linkedSeller, payload: sellerPayload({ role: 'admin' }) }), null);
  assert.equal(checkLinkedDeleteAuthorization({ editor: manager, target: linkedSeller }), LINKED_ACCOUNT_FORBIDDEN);
  assert.equal(checkLinkedDeleteAuthorization({ editor: forecastManager, target: linkedSeller }), null);
  assert.equal(checkLinkedDeleteAuthorization({ editor: superuser, target: linkedSeller }), null);
  assert.equal(checkLinkedDeleteAuthorization({ editor: manager, target: { id: 20, role: 'operador', odoo_user_id: null } }), null);
});

test('F1: la bitácora guarda solo los nombres de los campos cambiados', () => {
  const fields = changedAccessFields(linkedSeller, sellerPayload({ password: 'secreta123', email: 'nuevo@x.mx' }));
  assert.deepEqual(fields, ['contraseña', 'correo']);
  assert.doesNotMatch(JSON.stringify(fields), /secreta|nuevo@/);
});
