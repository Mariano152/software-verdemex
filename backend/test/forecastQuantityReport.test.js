import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastQuantityReport } from '../src/utils/forecastQuantityReport.js';

test('compara solo el mismo SKU y UDM, dentro del alcance del vendedor', () => {
  const line = (name, quantity) => ({ product: { id: 30, name: 'Grava' }, uom: { id: 1, name }, quantity });
  const rows = forecastQuantityReport({
    sellers: [{ id: 1, odoo_user_id: 2 }],
    products: [{ id: 10, seller_user_id: 1, odoo_product_id: 30, product_name: 'Grava', uom_code: 't', uom_name: 'Toneladas' }],
    forecasts: [{ client_product_id: 10, quantity: '10.5' }],
    commitments: [
      { client_product_id: 10, week_start: '2026-12-07', quantity: '2.5' },
      { client_product_id: 10, week_start: '2026-12-14', quantity: '3.75' }
    ],
    invoices: [
      { salesperson: { id: 2 }, productQuantities: [line('Tonelada', 4), line('kg', 500)] },
      { salesperson: { id: 9 }, productQuantities: [line('Tonelada', 100)] }
    ]
  });
  const ton = rows.find((row) => row.unit === 't');
  assert.deepEqual([ton.forecast, ton.commitment, ton.actual], [10.5, 6.25, 4]);
  assert.deepEqual(ton.weekly, { '2026-12-07': 2.5, '2026-12-14': 3.75 });
  const kg = rows.find((row) => row.unit === 'kg');
  assert.deepEqual([kg.forecast, kg.actual], [null, 500]);
});
