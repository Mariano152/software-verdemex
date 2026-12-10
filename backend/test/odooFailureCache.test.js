import test from 'node:test';
import assert from 'node:assert/strict';

// Odoo falso: no hay red ni credenciales reales. Solo se prueba que una caída se recuerda unos segundos.
process.env.ODOO_RPC_URL = 'http://odoo.invalid';
process.env.ODOO_DATABASE = 'test';
process.env.ODOO_USERNAME = 'test';
process.env.ODOO_API_KEY = 'test';

const { odooService } = await import('../src/services/odooService.js');

test('R2: sin copia previa, una caída de Odoo se recuerda y la siguiente petición responde 503 sin esperar', async () => {
  let calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { calls += 1; throw new TypeError('fetch failed'); };
  try {
    await assert.rejects(odooService.getSellerClientLinks(), (error) => error.status === 503);
    const afterFirst = calls;
    assert.ok(afterFirst > 0);
    await assert.rejects(odooService.getSellerClientLinks(), (error) => error.status === 503 && error.code === 'ODOO_UNAVAILABLE');
    assert.equal(calls, afterFirst, 'no debe volver a llamar a Odoo durante la ventana de fallo');

    await assert.rejects(odooService.getCustomerInvoices({ from: '2026-12-01', to: '2026-12-31', includeLines: false }), (error) => error.status === 503);
    const afterInvoices = calls;
    await assert.rejects(odooService.getCustomerInvoices({ from: '2026-12-01', to: '2026-12-31', includeLines: false }), (error) => error.status === 503);
    assert.equal(calls, afterInvoices);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('F3: getInvoicesForRanges rechaza más de MAX_INVOICE_MONTHS meses sin llamar a Odoo', async () => {
  let calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { calls += 1; throw new TypeError('fetch failed'); };
  try {
    await assert.rejects(
      odooService.getInvoicesForRanges([{ from: '2026-01-01', to: '2026-06-30' }]),
      (error) => error.status === 400 && error.code === 'TOO_MANY_MONTHS' && /amplio/.test(error.publicMessage)
    );
    assert.equal(calls, 0);
  } finally { globalThis.fetch = realFetch; }
});
