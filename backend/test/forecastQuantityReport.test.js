import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastQuantityReport, plantSummary } from '../src/utils/forecastQuantityReport.js';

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

test('separa cantidades y semanas del mismo producto por planta y vendedor', () => {
  const product = { active: true, seller_user_id: 1, plant_code: 'A', plant_name: 'A',
    odoo_product_id: 7, product_name: 'Vinaza', uom_code: 'm3', uom_name: 'm3' };
  const products = [{ ...product, id: 1 }, { ...product, id: 2, plant_code: 'B', plant_name: 'B' },
    { ...product, id: 3, seller_user_id: 2 }, { ...product, id: 4 }];
  const rows = products.map(({ id }) => ({ client_product_id: id, quantity: id * 10, week_start: '2026-12-07' }));
  const result = plantSummary(products, rows, [{ ...product, product_key: 'odoo:7', quantity: 100 }], rows, [1]);
  assert.deepEqual(result.map(r => [r.plantCode, r.target, r.forecast, r.available, r.weekly['2026-12-07']]),
    [['A', 100, 50, 50, 50], ['B', null, 20, null, 20]]);
});
