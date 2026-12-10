import test from 'node:test';
import assert from 'node:assert/strict';
import { errorHandler } from '../src/middleware/errorHandler.js';

const fakeRes = () => {
  const res = { statusCode: 200, body: null, headersSent: false };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (payload) => { res.body = payload; return res; };
  return res;
};

test('errorHandler: un 503 con publicMessage responde ese texto amigable; un 500 normal, el genérico', () => {
  const originalError = console.error; console.error = () => {};
  try {
    const odoo = Object.assign(new Error('Odoo no respondió en 30 s (detalle interno)'), { status: 503, publicMessage: 'No pudimos comunicarnos con Odoo. Intenta de nuevo en unos minutos.' });
    const res = fakeRes();
    errorHandler(odoo, {}, res, () => {});
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.message, odoo.publicMessage);
    assert.doesNotMatch(JSON.stringify(res.body), /detalle interno/);

    const res2 = fakeRes();
    errorHandler(new TypeError("Cannot read properties of undefined (reading 'x')"), {}, res2, () => {});
    assert.equal(res2.statusCode, 500);
    assert.doesNotMatch(res2.body.message, /undefined/);
  } finally { console.error = originalError; }
});

test('errorHandler: un 400 con publicMessage no expone el detalle interno', () => {
  const originalError = console.error; console.error = () => {};
  try {
    const res = fakeRes();
    errorHandler(Object.assign(new Error('Se pidieron 9 meses'), { status: 400, publicMessage: 'El periodo pedido es demasiado amplio.' }), {}, res, () => {});
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'El periodo pedido es demasiado amplio.');
  } finally { console.error = originalError; }
});
