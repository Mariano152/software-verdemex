import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_UNITS, buildSellerBlock, buildTeamTotals, canCaptureClient, canonicalBusinessUnit, compareTotals, computeUnassignedPool, forecastAccess,
  forecastEditState, isMonday, isUnlockActive, mergeSellerClientLinks, mexicoDate, mondayOf, monthBounds,
  listUnassignedClients, normalizeEntries, percent, pickActiveUnlock, resolveSellerScope, unlockExpiresAt, weekBounds,
  weekStartsInMonth, whatIfEditState
} from '../src/utils/forecastRules.js';

const NOW = new Date('2026-12-09T18:00:00Z');
const hoursFrom = (h) => new Date(NOW.getTime() + h * 3600000).toISOString();

// ---------- Fechas ----------
test('mexicoDate usa la hora de la Ciudad de México', () => {
  // 03:00 UTC del 7 de diciembre = 21:00 del 6 de diciembre en CDMX.
  assert.equal(mexicoDate(new Date('2026-12-07T03:00:00Z')), '2026-12-06');
  assert.equal(mexicoDate(new Date('2026-12-07T07:00:00Z')), '2026-12-07');
});

test('mondayOf y weekBounds: semana lunes a domingo', () => {
  assert.equal(mondayOf('2026-12-09'), '2026-12-07');
  assert.equal(mondayOf('2026-12-07'), '2026-12-07');
  assert.equal(mondayOf('2026-12-13'), '2026-12-07');
  assert.equal(mondayOf('2027-01-01'), '2026-12-28');
  assert.deepEqual(weekBounds('2026-12-28'), { from: '2026-12-28', to: '2027-01-03' });
  assert.equal(isMonday('2026-12-07'), true);
  assert.equal(isMonday('2026-12-08'), false);
  assert.equal(isMonday('2026-02-30'), false);
  assert.equal(isMonday('x'), false);
});

test('monthBounds y weekStartsInMonth', () => {
  assert.deepEqual(monthBounds(2026, 2), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(weekStartsInMonth(2026, 12), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  assert.deepEqual(weekStartsInMonth(2026, 6), ['2026-06-01', '2026-06-08', '2026-06-15', '2026-06-22', '2026-06-29']);
});

// ---------- Reaperturas ----------
test('unlockExpiresAt: 2h, 24h (default), 3d y hasta cerrar', () => {
  assert.equal(unlockExpiresAt('2h', NOW).toISOString(), hoursFrom(2));
  assert.equal(unlockExpiresAt(undefined, NOW).toISOString(), hoursFrom(24));
  assert.equal(unlockExpiresAt('', NOW).toISOString(), hoursFrom(24));
  assert.equal(unlockExpiresAt('3d', NOW).toISOString(), hoursFrom(72));
  assert.equal(unlockExpiresAt('open', NOW), null);
  assert.throws(() => unlockExpiresAt('99y', NOW), RangeError);
  assert.throws(() => unlockExpiresAt('__proto__', NOW), RangeError);
});

test('isUnlockActive: revocada, vencida, vigente y sin expiración', () => {
  assert.equal(isUnlockActive({ expires_at: hoursFrom(1) }, NOW), true);
  assert.equal(isUnlockActive({ expires_at: hoursFrom(-1) }, NOW), false);
  assert.equal(isUnlockActive({ expires_at: null }, NOW), true);
  assert.equal(isUnlockActive({ expires_at: null, revoked_at: hoursFrom(-1) }, NOW), false);
  assert.equal(isUnlockActive(null, NOW), false);
});

test('pickActiveUnlock prefiere la que no expira y luego la más larga', () => {
  const a = { id: 1, expires_at: hoursFrom(2) }, b = { id: 2, expires_at: hoursFrom(48) }, c = { id: 3, expires_at: null };
  assert.equal(pickActiveUnlock([a, b], NOW).id, 2);
  assert.equal(pickActiveUnlock([a, c, b], NOW).id, 3);
  assert.equal(pickActiveUnlock([{ id: 4, expires_at: hoursFrom(-1) }], NOW), null);
});

test('forecastEditState: abierto, cerrado y reabierto para el vendedor', () => {
  assert.deepEqual(forecastEditState({ period: null, now: NOW }), { editable: true, state: 'open', until: null });
  assert.equal(forecastEditState({ period: { is_locked: true }, now: NOW }).editable, false);
  const reopened = forecastEditState({ period: { is_locked: true }, unlocks: [{ id: 9, expires_at: hoursFrom(24) }], now: NOW });
  assert.equal(reopened.editable, true);
  assert.equal(reopened.state, 'unlocked');
  assert.equal(reopened.until, hoursFrom(24));
  const expired = forecastEditState({ period: { is_locked: true }, unlocks: [{ id: 9, expires_at: hoursFrom(-1) }], now: NOW });
  assert.equal(expired.editable, false);
});

test('whatIfEditState: semana actual abierta, pasada cerrada salvo reapertura, futura bloqueada', () => {
  const today = '2026-12-09';
  assert.equal(whatIfEditState({ weekStart: '2026-12-07', today, now: NOW }).state, 'open');
  assert.equal(whatIfEditState({ weekStart: '2026-11-30', today, now: NOW }).editable, false);
  assert.equal(whatIfEditState({ weekStart: '2026-12-14', today, now: NOW }).state, 'future');
  const unlocks = [{ id: 1, week_start: '2026-11-30', expires_at: hoursFrom(2) }];
  assert.equal(whatIfEditState({ weekStart: '2026-11-30', today, unlocks, now: NOW }).state, 'unlocked');
  // Una reapertura de otra semana no abre esta.
  assert.equal(whatIfEditState({ weekStart: '2026-11-23', today, unlocks, now: NOW }).editable, false);
});

// ---------- Alcance ----------
test('forecastAccess por rol y permisos', () => {
  assert.deepEqual(forecastAccess({ role: 'vendedor', odoo_user_id: 7 }), { allowed: true, isSeller: true, canViewTeam: false, canManage: false });
  assert.equal(forecastAccess({ role: 'vendedor' }).allowed, false);
  assert.deepEqual(forecastAccess({ role: 'admin', permissions: ['forecast.view'] }), { allowed: true, isSeller: false, canViewTeam: true, canManage: false });
  assert.deepEqual(forecastAccess({ role: 'admin', permissions: [], odoo_user_id: 9 }), { allowed: true, isSeller: true, canViewTeam: false, canManage: false });
  assert.equal(forecastAccess({ role: 'admin', permissions: ['dashboard.view'] }).allowed, false);
  assert.equal(forecastAccess({ role: 'admin', email: 'admin@verdemex.local', permissions: [] }).canManage, true);
  // Un vendedor con permisos inyectados no obtiene vista de equipo.
  assert.equal(forecastAccess({ role: 'vendedor', odoo_user_id: 7, permissions: ['forecast.manage'] }).canManage, false);
  assert.equal(forecastAccess({ role: 'conductor', odoo_user_id: 7 }).allowed, false);
});

test('resolveSellerScope: el vendedor solo se ve a sí mismo', () => {
  const seller = { id: 5 };
  const own = forecastAccess({ role: 'vendedor', odoo_user_id: 7 });
  assert.deepEqual(resolveSellerScope(seller, own, undefined), { sellerIds: [5] });
  assert.deepEqual(resolveSellerScope(seller, own, '5'), { sellerIds: [5] });
  assert.ok(resolveSellerScope(seller, own, '6').error);
  const team = forecastAccess({ role: 'admin', permissions: ['forecast.view'] });
  assert.deepEqual(resolveSellerScope({ id: 1 }, team, ''), { sellerIds: null });
  assert.deepEqual(resolveSellerScope({ id: 1 }, team, '6'), { sellerIds: [6] });
});

// ---------- Vínculos ----------
test('mergeSellerClientLinks une asignados y con factura previa, por cliente comercial', () => {
  const links = mergeSellerClientLinks(
    [{ id: 10, name: 'Acme', salespersonId: 7 }, { id: 11, name: 'Contacto Beta', salespersonId: 7, commercialId: 12, commercialName: 'Beta SA' }],
    [{ sellerId: 7, partnerId: 10, partnerName: 'Acme' }, { sellerId: 8, partnerId: 10, partnerName: 'Acme' }, { sellerId: 8, partnerId: 30, partnerName: 'Gamma' }]
  );
  assert.deepEqual([...links.get(7).keys()].sort(), [10, 12]);
  assert.deepEqual(links.get(7).get(10), { id: 10, name: 'Acme', assigned: true, invoiced: true });
  assert.equal(links.get(7).get(12).name, 'Beta SA');
  // Un cliente puede pertenecer a varios vendedores.
  assert.deepEqual([...links.get(8).keys()].sort(), [10, 30]);
  assert.equal(links.get(8).get(10).assigned, false);
});

// ---------- Clientes sin vendedor ----------
const POOL_INPUT = {
  customers: [
    { id: 1, name: 'Libre SA', salespersonId: null },
    { id: 2, name: 'Facturado SA', salespersonId: null },
    { id: 3, name: 'Empresa con contacto asignado', salespersonId: null },
    { id: 4, name: 'Contacto de 3', salespersonId: null, commercialId: 3, commercialName: 'Empresa con contacto asignado' },
    { id: 5, name: 'Asignado a usuario sin cuenta', salespersonId: 99 },
    { id: 6, name: 'Contacto de Libre Dos', salespersonId: null, commercialId: 7, commercialName: 'Libre Dos SA' }
  ],
  assigned: [
    { id: 8, salespersonId: 7, commercialId: 3 },
    { id: 5, salespersonId: 99, commercialId: 5 }
  ],
  invoiced: [{ sellerId: 8, partnerId: 2 }]
};

test('computeUnassignedPool: solo clientes sin vendedor asignado y sin facturas de nadie', () => {
  const pool = computeUnassignedPool(POOL_INPUT);
  assert.deepEqual([...pool.keys()].sort(), [1, 7]);
  // El pool trabaja con el cliente comercial (empresa), no con el contacto.
  assert.equal(pool.get(7).name, 'Libre Dos SA');
  assert.equal(pool.has(2), false, 'un cliente facturado ya no está sin vendedor');
  assert.equal(pool.has(3), false, 'un contacto asignado cubre a su empresa');
  assert.equal(pool.has(5), false, 'asignado a un usuario de Odoo sin cuenta sigue asignado');
});

test('canCaptureClient: vinculado, sin vendedor o con captura propia previa', () => {
  const links = mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }], []);
  const pool = computeUnassignedPool(POOL_INPUT);
  assert.equal(canCaptureClient({ links, pool, odooUserId: 7, partnerId: 10 }), true);
  assert.equal(canCaptureClient({ links, pool, odooUserId: 7, partnerId: 1 }), true);
  assert.equal(canCaptureClient({ links, pool, odooUserId: 7, partnerId: 2 }), false);
  // Ya lo había capturado (antes de que se asignara a otro vendedor): conserva y puede corregir su captura.
  assert.equal(canCaptureClient({ links, pool, odooUserId: 7, partnerId: 2, ownPartnerIds: [2] }), true);
  assert.equal(canCaptureClient({ links, pool, odooUserId: 8, partnerId: 10 }), false);
});

test('listUnassignedClients: no exclusivo, muestra quién capturó y marca duplicados', () => {
  const pool = computeUnassignedPool(POOL_INPUT);
  const captures = [
    { seller_user_id: 1, odoo_partner_id: 1, amount: '100', first_name: 'Ana', last_name: 'López' },
    { seller_user_id: 2, odoo_partner_id: 1, amount: '50', first_name: 'Carlos', last_name: 'Ruiz' },
    { seller_user_id: 1, odoo_partner_id: 7, amount: '500', first_name: 'Ana', last_name: 'López' },
    { seller_user_id: 2, odoo_partner_id: 10, amount: '999', first_name: 'Carlos', last_name: 'Ruiz' } // no es sin asignación
  ];
  const result = listUnassignedClients(pool, captures);
  assert.equal(result.total, 2);
  assert.equal(result.capturedCount, 2);
  assert.equal(result.duplicateCount, 1);
  assert.equal(result.clients[0].partnerId, 7, 'el mayor forecast capturado va antes que los duplicados de menor monto');
  assert.deepEqual(result.clients[0].capturedBy.map((c) => [c.name, c.amount]), [['Ana López', 500]]);
  assert.deepEqual(result.clients[1].capturedBy.map((c) => [c.name, c.amount]), [['Ana López', 100], ['Carlos Ruiz', 50]]);
});

test('cliente sin asignación: varios vendedores pueden capturarlo y cada cantidad cuenta', () => {
  const pool = computeUnassignedPool(POOL_INPUT);
  const links = mergeSellerClientLinks([], []);
  assert.equal(canCaptureClient({ links, pool, odooUserId: 7, partnerId: 1 }), true);
  assert.equal(canCaptureClient({ links, pool, odooUserId: 8, partnerId: 1 }), true);
  const forecasts = [{ seller_user_id: 1, odoo_partner_id: 1, amount: 100 }, { seller_user_id: 2, odoo_partner_id: 1, amount: 50 }];
  const a = buildSellerBlock({ seller: { id: 1, odoo_user_id: 7 }, links, pool, forecasts });
  const b = buildSellerBlock({ seller: { id: 2, odoo_user_id: 8 }, links, pool, forecasts });
  assert.equal(buildTeamTotals([a, b]).forecast, 150);
  // Para otro vendedor sin captura, el cliente sigue disponible aunque otros ya lo capturaron.
  const c = buildSellerBlock({ seller: { id: 3, odoo_user_id: 9 }, links, pool, forecasts });
  assert.ok(c.unassignedAvailable.some((x) => x.partnerId === 1));
  assert.equal(c.completeness.total, 0);
});

// ---------- Tablero ----------
const SELLER = { id: 1, first_name: 'Ana', last_name: 'López', odoo_user_id: 7, role: 'vendedor' };
const inv = (seller, partner, untaxed, commercial, businessAmounts = {}) => ({ salesperson: { id: seller }, customer: { id: partner, name: `P${partner}` }, commercialPartner: commercial ? { id: commercial, name: `C${commercial}` } : null, untaxed, businessAmounts });

test('canonicalBusinessUnit normaliza las cinco categorías de producto de Odoo', () => {
  assert.deepEqual(BUSINESS_UNITS, ['Renta', 'Recolección', 'Disposición', 'Composta', 'Entrega']);
  assert.equal(canonicalBusinessUnit('Servicios / Disposición final'), 'Disposición');
  assert.equal(canonicalBusinessUnit('OPERACIÓN / Recoleccion urbana'), 'Recolección');
  assert.equal(canonicalBusinessUnit('Renta de maquinaria / Retroexcavadora'), 'Renta');
  assert.equal(canonicalBusinessUnit('Productos / Composta premium'), 'Composta');
  assert.equal(canonicalBusinessUnit('Servicios / Flete local'), 'Entrega');
  assert.equal(canonicalBusinessUnit('Otra categoría'), 'Sin clasificar');
});

test('buildSellerBlock agrega unidades reales y conserva último cambio semanal por cliente', () => {
  const links = mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }], []);
  const block = buildSellerBlock({
    seller: SELLER, links,
    forecasts: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 1000, customer_name: 'Acme' }],
    whatIfMonth: [
      { seller_user_id: 1, odoo_partner_id: 10, amount: 300, week_start: '2026-12-07' },
      { seller_user_id: 1, odoo_partner_id: 10, amount: 450, week_start: '2026-12-14' }
    ],
    invoicesMonth: [inv(7, 10, 800, null, { Disposición: 700, Composta: 100 })]
  });
  const client = block.clients[0];
  assert.equal(client.businessUnit, 'Disposición', 'unidad dominante del actual clasificado');
  assert.deepEqual(client.businessAmounts, { Disposición: 700, Composta: 100 });
  assert.equal(client.sellerName, 'Ana López');
  assert.equal(client.latestWhatIf, 450);
  assert.equal(client.latestWhatIfWeek, '2026-12-14');
  assert.equal(client.previousWhatIf, 300);
  assert.equal(client.hasPreviousWhatIf, true);
  assert.equal(client.whatIfChange, 150);
  assert.equal(client.sellerUserId, 1);
  const disposition = block.businessUnits.find((unit) => unit.name === 'Disposición');
  const composta = block.businessUnits.find((unit) => unit.name === 'Composta');
  assert.deepEqual({ clients: disposition.clients, forecast: disposition.forecast, actual: disposition.actual, whatIf: disposition.whatIf, delta: disposition.delta }, { clients: 1, forecast: 1000, actual: 700, whatIf: 450, delta: -300 });
  assert.equal(composta.actual, 100, 'Actuales se asignan por línea aunque el cliente tenga otra unidad dominante');
  assert.equal(composta.clients, 1, 'un cliente cuenta en cada unidad donde tuvo transacciones reales');
});

test('buildSellerBlock: avance n de m, faltantes primero, real por cliente comercial', () => {
  const links = mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }, { id: 11, name: 'Beta', salespersonId: 7 }, { id: 12, name: 'Zeta', salespersonId: 7 }], []);
  const block = buildSellerBlock({
    seller: SELLER, links,
    forecasts: [{ seller_user_id: 1, odoo_partner_id: 10, amount: '1000', customer_name: 'Acme' }, { seller_user_id: 2, odoo_partner_id: 11, amount: '999' }],
    whatIfMonth: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 300 }, { seller_user_id: 1, odoo_partner_id: 10, amount: 200 }],
    whatIfWeek: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 200 }],
    invoicesMonth: [inv(7, 100, 800, 10), inv(8, 10, 5000, 10)],
    invoicesWeek: [inv(7, 10, 150)]
  });
  assert.deepEqual(block.completeness, { captured: 1, total: 3, weekCaptured: 1, pct: 33.3 });
  assert.deepEqual(block.missing.map((m) => m.name), ['Beta', 'Zeta']);
  assert.equal(block.clients[0].hasForecast, false, 'los faltantes van primero');
  const acme = block.clients.find((c) => c.partnerId === 10);
  assert.equal(acme.realMonth, 800, 'solo cuenta facturas de este vendedor, por cliente comercial');
  assert.equal(acme.whatIfMonth, 500);
  assert.equal(acme.pctForecast, 80);
  assert.equal(block.totals.forecast, 1000);
  assert.equal(block.totals.gapForecast, -200);
  assert.equal(block.totals.realWeek, 150);
  assert.equal(block.totals.pctWeek, 75);
});

test('buildSellerBlock: un cliente sin vendedor no cuenta en el avance hasta que el vendedor lo toma', () => {
  const links = mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }], []);
  const pool = computeUnassignedPool(POOL_INPUT);
  const before = buildSellerBlock({ seller: SELLER, links, pool });
  assert.equal(before.completeness.total, 1);
  assert.deepEqual(before.unassignedAvailable.map((c) => c.partnerId).sort(), [1, 7]);
  assert.equal(before.clients.some((c) => c.unassigned), false);

  const after = buildSellerBlock({ seller: SELLER, links, pool, forecasts: [{ seller_user_id: 1, odoo_partner_id: 1, amount: 50, customer_name: 'Libre SA' }] });
  assert.equal(after.completeness.total, 2);
  assert.equal(after.completeness.captured, 1);
  assert.equal(after.clients.find((c) => c.partnerId === 1).unassigned, true);
  assert.deepEqual(after.unassignedAvailable.map((c) => c.partnerId), [7]);
});

test('buildSellerBlock: la captura sobrevive si el cliente pasa a otro vendedor', () => {
  const links = mergeSellerClientLinks([], [{ sellerId: 8, partnerId: 1, partnerName: 'Libre SA' }]);
  const block = buildSellerBlock({ seller: SELLER, links, pool: new Map(), forecasts: [{ seller_user_id: 1, odoo_partner_id: 1, amount: 50, customer_name: 'Libre SA' }] });
  const row = block.clients.find((c) => c.partnerId === 1);
  assert.equal(row.forecast, 50);
  assert.equal(row.linked, false);
  assert.equal(row.unassigned, false);
  assert.equal(block.completeness.total, 1);
});

test('buildSellerBlock sin clientes (vista de equipo) solo resume', () => {
  const links = mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }], []);
  const block = buildSellerBlock({ seller: SELLER, links, includeClients: false });
  assert.equal(block.clients, undefined);
  assert.equal(block.unassignedAvailable, undefined);
  assert.equal(block.missingCount, 1);
});

test('buildTeamTotals suma vendedores y cuenta los completos', () => {
  const links = mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }, { id: 20, name: 'B', salespersonId: 8 }], []);
  const a = buildSellerBlock({ seller: SELLER, links, forecasts: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 100 }], invoicesMonth: [inv(7, 10, 50, null, { Disposición: 50 })] });
  const b = buildSellerBlock({ seller: { id: 2, first_name: 'Beto', odoo_user_id: 8 }, links, invoicesMonth: [inv(8, 20, 30, null, { Composta: 30 })] });
  const team = buildTeamTotals([a, b]);
  assert.equal(team.forecast, 100);
  assert.equal(team.realMonth, 80);
  assert.deepEqual(team.completeness, { captured: 1, total: 2, pct: 50, sellersComplete: 1, sellers: 2 });
  assert.equal(team.clients.length, 2);
  assert.equal(team.clients.find((client) => client.partnerId === 20).sellerName, 'Beto');
  assert.equal(team.businessUnits.find((unit) => unit.name === 'Disposición').actual, 50);
  assert.equal(team.businessUnits.find((unit) => unit.name === 'Composta').actual, 30);
});

test('percent y compareTotals', () => {
  assert.equal(percent(50, 0), null);
  assert.equal(percent(1, 3), 33.3);
  const totals = compareTotals({ forecast: 100, whatIfMonth: 80, realMonth: 90 });
  assert.equal(totals.gapWhatIf, 10);
  assert.equal(totals.whatIfVsForecast, 80);
  assert.equal(totals.pctWeek, null);
});

test('normalizeEntries valida cantidades y lotes', () => {
  assert.deepEqual(normalizeEntries({ partnerId: '10', amount: '12.345' }), { entries: [{ partnerId: 10, amount: 12.35 }] });
  assert.deepEqual(normalizeEntries({ entries: [{ partnerId: 1, amount: 0 }, { partnerId: 1, amount: 5 }] }).entries, [{ partnerId: 1, amount: 5 }]);
  assert.ok(normalizeEntries({ partnerId: 1, amount: -1 }).error);
  assert.ok(normalizeEntries({ partnerId: 1, amount: '' }).error);
  assert.ok(normalizeEntries({ partnerId: 'x', amount: 1 }).error);
  assert.ok(normalizeEntries({ partnerId: 1, amount: 'Infinity' }).error);
  assert.ok(normalizeEntries({ entries: [] }).error);
  assert.ok(normalizeEntries({ entries: Array.from({ length: 501 }, (_, i) => ({ partnerId: i + 1, amount: 1 })) }).error);
});

// ---------- Ventanas, meses terminados y periodo del what-if (S1, C2, C7, C10) ----------
import * as Rules from '../src/utils/forecastRules.js';

test('día 1 a las 00:00 de México ya es el mes nuevo (06:00 UTC); 23:59 del día anterior no', () => {
  assert.equal(Rules.mexicoDate(new Date('2027-01-01T06:00:00Z')), '2027-01-01');
  assert.equal(Rules.mexicoDate(new Date('2027-01-01T05:59:00Z')), '2026-12-31');
  // Diciembre ya terminó el 1 de enero a las 00:00 de México.
  assert.equal(Rules.isPastMonth(2026, 12, '2027-01-01'), true);
  assert.equal(Rules.isPastMonth(2026, 12, '2026-12-31'), false);
});

test('domingo 23:59 sigue siendo la semana; lunes 00:00 (México) empieza la siguiente', () => {
  const sunday = Rules.mexicoDate(new Date('2026-12-14T05:59:00Z')); // domingo 13 dic 23:59 CDMX
  const monday = Rules.mexicoDate(new Date('2026-12-14T06:00:00Z')); // lunes 14 dic 00:00 CDMX
  assert.equal(Rules.mondayOf(sunday), '2026-12-07');
  assert.equal(Rules.mondayOf(monday), '2026-12-14');
  assert.equal(Rules.whatIfEditState({ weekStart: '2026-12-07', today: sunday }).state, 'open');
  assert.equal(Rules.whatIfEditState({ weekStart: '2026-12-07', today: monday }).state, 'closed');
});

test('periodWindowError: escrituras [-12, +1] meses y lecturas [-24, +1], cruzando diciembre→enero', () => {
  const today = '2026-12-09';
  assert.equal(Rules.periodWindowError(2027, 1, today, 'write'), null);
  assert.ok(Rules.periodWindowError(2027, 2, today, 'write'));
  assert.equal(Rules.periodWindowError(2025, 12, today, 'write'), null);
  assert.ok(Rules.periodWindowError(2025, 11, today, 'write'));
  assert.equal(Rules.periodWindowError(2024, 12, today, 'read'), null);
  assert.ok(Rules.periodWindowError(2024, 11, today, 'read'));
  assert.ok(Rules.periodWindowError(2027, 2, today, 'read'));
  assert.ok(Rules.periodWindowError(2028, 12, today, 'read'));
  assert.ok(Rules.periodWindowError(2026, 13, today, 'read'));
  assert.equal(Rules.monthOffset(2027, 1, '2026-12-31'), 1);
  assert.equal(Rules.monthOffset(2026, 12, '2027-01-01'), -1);
});

test('mes terminado: cerrado aunque nadie lo cerró, salvo reapertura activa', () => {
  const now = new Date('2027-01-05T18:00:00Z');
  const closed = Rules.forecastEditState({ period: null, ended: true, now });
  assert.deepEqual([closed.editable, closed.state, closed.reason], [false, 'closed', 'ended']);
  const locked = Rules.forecastEditState({ period: { is_locked: true }, ended: true, now });
  assert.equal(locked.reason, 'locked');
  const reopened = Rules.forecastEditState({ period: { is_locked: false }, ended: true, unlocks: [{ id: 1, expires_at: '2027-01-06T18:00:00Z' }], now });
  assert.deepEqual([reopened.editable, reopened.state], [true, 'unlocked']);
});

test('weekWindowError: últimas 26 semanas y la actual; ni futuras ni más antiguas', () => {
  const today = '2026-12-09';
  assert.equal(Rules.weekWindowError('2026-12-07', today), null);
  assert.equal(Rules.weeksAgo('2026-06-08', today), 26);
  assert.equal(Rules.weekWindowError('2026-06-08', today), null);
  assert.ok(Rules.weekWindowError('2026-06-01', today));
  assert.ok(Rules.weekWindowError('2026-12-14', today));
  assert.ok(Rules.weekWindowError('2026-12-08', today));
  // Cruza el año: la última semana de 2026 vista desde enero de 2027.
  assert.equal(Rules.weeksAgo('2026-12-28', '2027-01-05'), 1);
});

test('weekStartsInMonth y whatIfSpan cruzan mes y año', () => {
  assert.deepEqual(Rules.weekStartsInMonth(2027, 1), ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']);
  assert.deepEqual(Rules.whatIfSpan(2026, 12), { from: '2026-12-07', to: '2027-01-03' });
  assert.deepEqual(Rules.whatIfSpan(2026, 6), { from: '2026-06-01', to: '2026-07-05' });
});

test('el real vs what-if usa el periodo del what-if; el real vs forecast, el mes calendario', () => {
  const links = Rules.mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }], []);
  const seller = { id: 1, odoo_user_id: 7 };
  const row = (date, untaxed) => ({ salesperson: { id: 7 }, customer: { id: 10 }, commercialPartner: { id: 10, name: 'Acme' }, untaxed, invoiceDate: date });
  // Diciembre 2026: el what-if va del 7 dic al 3 ene. Una factura del 2 dic solo cuenta en el mes; la del 2 ene solo en el what-if.
  const span = Rules.whatIfSpan(2026, 12);
  const all = [row('2026-12-02', 100), row('2026-12-15', 300), row('2027-01-02', 50)];
  const inRange = (r) => all.filter((x) => x.invoiceDate >= r.from && x.invoiceDate <= r.to);
  const block = Rules.buildSellerBlock({
    seller, links, forecasts: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 400 }],
    whatIfMonth: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 700 }],
    invoicesMonth: inRange(Rules.monthBounds(2026, 12)), invoicesWhatIf: inRange(span)
  });
  assert.equal(block.totals.realMonth, 400);
  assert.equal(block.totals.realWhatIf, 350);
  assert.equal(block.totals.pctForecast, 100);
  assert.equal(block.totals.pctWhatIf, 50);
  assert.equal(block.totals.gapWhatIf, -350);
});

test('normalizeEntries rechaza coerciones (null, true, [], {}, "12abc", 1.5)', () => {
  const bad = [
    { partnerId: 1, amount: null }, { partnerId: 1, amount: true }, { partnerId: 1, amount: [] }, { partnerId: 1, amount: {} },
    { partnerId: 1, amount: '1e3' }, { partnerId: 1, amount: ' ' }, { partnerId: '12abc', amount: 1 }, { partnerId: 1.5, amount: 1 },
    { partnerId: true, amount: 1 }, { partnerId: [3], amount: 1 }, { partnerId: '0', amount: 1 }, { partnerId: -3, amount: 1 }
  ];
  bad.forEach((entry) => assert.ok(Rules.normalizeEntries(entry).error, JSON.stringify(entry)));
  assert.deepEqual(Rules.normalizeEntries({ partnerId: ' 12 ', amount: ' 5.5 ' }).entries, [{ partnerId: 12, amount: 5.5 }]);
  assert.deepEqual(Rules.normalizeEntries({ partnerId: 12, amount: 0 }).entries, [{ partnerId: 12, amount: 0 }]);
});

// ---------- H1 / R1: carga de Odoo acotada ----------
import { MAX_INVOICE_MONTHS, dashboardWeekError, inAnyRange, invoiceRangesFor, monthsCovering, periodWindowError as pwe } from '../src/utils/forecastRules.js';

test('H1: la URL del exploit (mes 2024-12 + semana 2026-12-07) pide como máximo 4 meses', () => {
  const today = '2026-12-09';
  const ranges = invoiceRangesFor({ year: 2024, month: 12, weekStart: '2026-12-07', today });
  const months = monthsCovering(ranges.list);
  assert.ok(months.length <= MAX_INVOICE_MONTHS, `pidió ${months.length} meses`);
  assert.deepEqual(months.map((m) => m.from), ['2024-12-01', '2025-01-01', '2026-12-01']);
});

test('H1: ningún rango pasa de hoy y un mes futuro no pide nada', () => {
  const today = '2026-12-09';
  const r = invoiceRangesFor({ year: 2026, month: 12, weekStart: '2026-12-07', today });
  assert.equal(r.calendar.to, today);
  assert.equal(r.whatIf.to, today);
  assert.equal(r.week.to, today);
  const next = invoiceRangesFor({ year: 2027, month: 1, weekStart: '2026-12-07', today });
  assert.deepEqual(monthsCovering(next.list).map((m) => m.from), ['2026-12-01']);
});

test('H1: peor caso de meses (cualquier mes del último año y cualquier semana válida) <= 4', () => {
  const today = '2026-12-09';
  for (let back = 0; back <= 24; back += 1) {
    const idx = 2026 * 12 + 11 - back;
    const year = Math.floor(idx / 12); const month = (idx % 12) + 1;
    const weeks = [mondayOf(today), ...weekStartsInMonth(year, month)];
    for (const weekStart of weeks) {
      if (dashboardWeekError(weekStart, year, month, today)) continue;
      const months = monthsCovering(invoiceRangesFor({ year, month, weekStart, today }).list);
      assert.ok(months.length <= MAX_INVOICE_MONTHS, `${year}-${month} ${weekStart}: ${months.length}`);
    }
  }
});

test('H1: la semana debe ser la actual o del periodo what-if del mes', () => {
  const today = '2026-12-09';
  assert.equal(dashboardWeekError('2026-12-07', 2024, 12, today), null); // semana en curso: siempre válida
  assert.equal(dashboardWeekError('2026-11-02', 2026, 12, today), 'Esa semana no pertenece al mes seleccionado');
  assert.equal(dashboardWeekError('2026-11-30', 2026, 11, today), null); // semana del 30 nov pertenece a noviembre
  assert.equal(dashboardWeekError('2026-11-30', 2026, 12, today), 'Esa semana no pertenece al mes seleccionado');
  assert.match(dashboardWeekError('2026-12-08', 2026, 12, today), /lunes/);
});

test('H1: la consulta hacia adelante llega solo al próximo mes', () => {
  assert.equal(pwe(2027, 1, '2026-12-09', 'read'), null);
  assert.ok(pwe(2027, 2, '2026-12-09', 'read'));
  assert.equal(pwe(2024, 12, '2026-12-09', 'read'), null);
  assert.ok(pwe(2024, 11, '2026-12-09', 'read'));
});

test('R1: monthsCovering quita meses repetidos y no rellena huecos; inAnyRange', () => {
  const months = monthsCovering([{ from: '2026-12-01', to: '2026-12-31' }, { from: '2026-11-30', to: '2027-01-03' }, { from: '2025-01-06', to: '2025-01-12' }, { from: '2026-12-10', to: '2026-12-09' }, null]);
  assert.deepEqual(months.map((m) => m.from), ['2025-01-01', '2026-11-01', '2026-12-01', '2027-01-01']);
  assert.equal(months[1].to, '2026-11-30');
  assert.ok(inAnyRange('2025-01-07', [{ from: '2025-01-06', to: '2025-01-12' }]));
  assert.ok(!inAnyRange('2025-02-07', [{ from: '2025-01-06', to: '2025-01-12' }]));
});

import { forecastManagerNames } from '../src/utils/forecastRules.js';
test('G1: forecastManagerNames devuelve solo nombres de quien tiene forecast.manage o es la cuenta principal', () => {
  const names = forecastManagerNames([
    { first_name: 'Laura', last_name: 'Admin', role: 'admin', email: 'laura@x.mx', permissions: ['forecast.manage'] },
    { first_name: 'Pedro', last_name: 'Flota', role: 'admin', email: 'pedro@x.mx', permissions: ['vehicles.view', 'users.manage'] },
    { first_name: 'Cuenta', last_name: 'Principal', role: 'admin', email: 'admin@verdemex.local', permissions: [] }
  ]);
  assert.deepEqual(names, ['Laura Admin', 'Cuenta Principal']);
  assert.doesNotMatch(JSON.stringify(names), /@/);
});

test('G2: el % del compromiso solo cuenta lo facturado a clientes con compromiso', () => {
  const links = Rules.mergeSellerClientLinks([{ id: 10, name: 'Acme', salespersonId: 7 }, { id: 11, name: 'Beta', salespersonId: 7 }], []);
  const seller = { id: 1, odoo_user_id: 7 };
  const row = (p, untaxed) => ({ salesperson: { id: 7 }, customer: { id: p }, commercialPartner: { id: p, name: 'x' }, untaxed, invoiceDate: '2026-12-15' });
  const block = Rules.buildSellerBlock({
    seller, links, whatIfMonth: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 100 }],
    invoicesMonth: [row(10, 80), row(11, 1000)], invoicesWhatIf: [row(10, 80), row(11, 1000)]
  });
  assert.equal(block.totals.pctWhatIf, 80); // antes: 1,080%
  assert.equal(block.totals.realWhatIfUncommitted, 1000);
  assert.equal(block.totals.gapWhatIf, -20);
  const team = Rules.buildTeamTotals([block, block]);
  assert.equal(team.pctWhatIf, 80);
  assert.equal(team.realWhatIfUncommitted, 2000);
});

// ---------- Ronda dueño: alcance por cuenta, KPIs comparables y series por semana ----------
import { SESSION_CHANGED, dashboardScope, sessionMismatch } from '../src/utils/forecastRules.js';

const vendedora = { id: 1, role: 'vendedor', first_name: 'Ana', last_name: 'L', odoo_user_id: 7, permissions: [] };
const adminVendedor = { id: 2, role: 'admin', first_name: 'Mafer', last_name: 'G', odoo_user_id: 8, permissions: ['forecast.view', 'forecast.manage'] };
const adminSinVinculo = { id: 3, role: 'admin', email: 'admin@verdemex.local', first_name: 'Cuenta', last_name: 'Principal', odoo_user_id: null, permissions: [] };
const sellersDb = [vendedora, adminVendedor];

test('alcance: admin sin vínculo no tiene captura propia; ve el equipo', () => {
  const s = dashboardScope({ user: adminSinVinculo, access: Rules.forecastAccess(adminSinVinculo), allSellers: sellersDb });
  assert.equal(s.self, null);
  assert.deepEqual(s.team.map((x) => x.id), [1, 2]);
  assert.deepEqual(s.readIds, [1, 2]);
});

test('alcance: admin con vínculo tiene su propia captura (él mismo) y el equipo por separado', () => {
  const s = dashboardScope({ user: adminVendedor, access: Rules.forecastAccess(adminVendedor), allSellers: sellersDb });
  assert.equal(s.self.id, 2);
  assert.deepEqual(s.team.map((x) => x.id), [1, 2]);
});

test('alcance: el vendedor solo se lee a sí mismo y no puede pedir a otro', () => {
  const access = Rules.forecastAccess(vendedora);
  const s = dashboardScope({ user: vendedora, access, allSellers: sellersDb });
  assert.equal(s.self.id, 1);
  assert.deepEqual(s.team, []);
  assert.deepEqual(s.readIds, [1]);
  assert.equal(dashboardScope({ user: vendedora, access, allSellers: sellersDb, requestedSellerId: '2' }).status, 403);
});

test('aislamiento: la captura de un vendedor nunca aparece en la de otro (aunque el admin lea a todos)', () => {
  const links = Rules.mergeSellerClientLinks([
    { id: 10, name: 'A', salespersonId: 7 }, { id: 11, name: 'B', salespersonId: 7 }, { id: 20, name: 'C', salespersonId: 8 }
  ], []);
  const forecasts = [
    { seller_user_id: 1, odoo_partner_id: 10, amount: 500 }, { seller_user_id: 1, odoo_partner_id: 11, amount: 500 }
  ];
  const adminBlock = Rules.buildSellerBlock({ seller: adminVendedor, links, forecasts });
  assert.equal(adminBlock.totals.forecast, 0);
  assert.equal(adminBlock.completeness.captured, 0);
  assert.equal(adminBlock.completeness.total, 1);
  const anaBlock = Rules.buildSellerBlock({ seller: vendedora, links, forecasts });
  assert.equal(anaBlock.totals.forecast, 1000);
  assert.equal(anaBlock.completeness.captured, 2);
});

test('aislamiento: dos vendedores capturan el mismo cliente sin asignación; cada uno ve solo lo suyo', () => {
  const pool = new Map([[99, { id: 99, name: 'Sin dueño' }]]);
  const links = Rules.mergeSellerClientLinks([], []);
  const forecasts = [{ seller_user_id: 1, odoo_partner_id: 99, amount: 100 }, { seller_user_id: 2, odoo_partner_id: 99, amount: 300 }];
  assert.equal(Rules.buildSellerBlock({ seller: vendedora, links, pool, forecasts }).totals.forecast, 100);
  assert.equal(Rules.buildSellerBlock({ seller: adminVendedor, links, pool, forecasts }).totals.forecast, 300);
  const list = Rules.listUnassignedClients(pool, forecasts.map((f) => ({ ...f, first_name: f.seller_user_id === 1 ? 'Ana' : 'Mafer' })));
  assert.equal(list.clients[0].duplicate, true);
});

test('sesión: una captura con otra cuenta esperada se rechaza', () => {
  assert.equal(sessionMismatch({ id: 2 }, 1), true);
  assert.equal(sessionMismatch({ id: 2 }, '2'), false);
  assert.equal(sessionMismatch({ id: 2 }, undefined), false);
  assert.match(SESSION_CHANGED, /otra pestaña/);
});

test('4) % del forecast solo con clientes que tienen forecast; la semana solo con clientes con compromiso', () => {
  const links = Rules.mergeSellerClientLinks([{ id: 10, name: 'A', salespersonId: 7 }, { id: 11, name: 'B', salespersonId: 7 }], []);
  const inv = (p, untaxed, date = '2026-12-08') => ({ salesperson: { id: 7 }, customer: { id: p }, commercialPartner: { id: p, name: 'x' }, untaxed, invoiceDate: date });
  const block = Rules.buildSellerBlock({
    seller: vendedora, links,
    forecasts: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 2000 }],
    whatIfWeek: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 1700 }],
    invoicesMonth: [inv(10, 1000), inv(11, 915293)], invoicesWeek: [inv(10, 1000), inv(11, 385761)]
  });
  assert.equal(block.totals.realMonth, 916293, 'Real total incluye clientes con y sin forecast');
  assert.equal(block.totals.realMonthComparable, 1000, 'Real registrado solo incluye clientes con forecast');
  assert.equal(block.totals.pctForecast, 50); // antes 45,814.7%
  assert.equal(block.totals.realWithoutForecast, 915293);
  assert.equal(block.totals.realMonth, block.totals.realMonthComparable + block.totals.realWithoutForecast);
  assert.equal(block.totals.pctWeek, Math.round((1000 / 1700) * 1000) / 10);
  assert.equal(block.totals.realWeekUncommitted, 385761);
});

test('3) serie por semana: compromiso vs real de esos clientes; el equipo suma por semana', () => {
  const links = Rules.mergeSellerClientLinks([{ id: 10, name: 'A', salespersonId: 7 }, { id: 11, name: 'B', salespersonId: 7 }], []);
  const inv = (p, untaxed, date) => ({ salesperson: { id: 7 }, customer: { id: p }, commercialPartner: { id: p, name: 'x' }, untaxed, invoiceDate: date });
  const monthWeeks = Rules.weekStartsInMonth(2026, 12);
  const block = Rules.buildSellerBlock({
    seller: vendedora, links, monthWeeks,
    whatIfMonth: [{ seller_user_id: 1, odoo_partner_id: 10, amount: 500, week_start: '2026-12-07' }],
    invoicesWhatIf: [inv(10, 300, '2026-12-08'), inv(11, 900, '2026-12-09'), inv(10, 50, '2026-12-15')]
  });
  assert.deepEqual(block.weeks[0], { weekStart: '2026-12-07', whatIf: 500, real: 1200, realCommitted: 300 });
  assert.deepEqual(block.weeks[1], { weekStart: '2026-12-14', whatIf: 0, real: 50, realCommitted: 0 });
  const team = Rules.buildTeamTotals([block, block]);
  assert.equal(team.weeks[0].realCommitted, 600);
});
