// Reglas puras del módulo Forecast / What-if (sin BD ni Odoo): fechas en hora de México,
// cierres y reaperturas, vínculo vendedor-cliente, alcance por rol y comparativos.
import { isSuperuser } from '../config/permissions.js';

export const MEXICO_TZ = 'America/Mexico_City';
export const BUSINESS_UNITS = ['Renta', 'Recolección', 'Disposición', 'Composta', 'Entrega'];
export const UNCLASSIFIED_BUSINESS_UNIT = 'Sin clasificar';

/** Convierte la ruta de categoría de producto de Odoo a las cinco unidades comerciales. */
export const canonicalBusinessUnit = (value) => {
  const text = String(value?.name ?? value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (text.includes('recoleccion')) return 'Recolección';
  if (text.includes('renta de maquinaria')) return 'Renta';
  if (text.includes('composta')) return 'Composta';
  if (text.includes('flete')) return 'Entrega';
  if (text.includes('disposicion')) return 'Disposición';
  return UNCLASSIFIED_BUSINESS_UNIT;
};
const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- Fechas ----------

/** Fecha 'YYYY-MM-DD' del instante dado en hora de la Ciudad de México. */
export const mexicoDate = (now = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: MEXICO_TZ, year: 'numeric', month: '2-digit', day: '2-digit'
}).format(now);

export const isIsoDate = (value) => {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const addDays = (dateString, days) => {
  const date = new Date(`${dateString}T12:00:00Z`);
  return new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10);
};

/** Lunes (inicio de semana) de una fecha 'YYYY-MM-DD'. */
export const mondayOf = (dateString) => {
  const date = new Date(`${dateString}T12:00:00Z`);
  const day = date.getUTCDay() || 7;
  return addDays(dateString, 1 - day);
};

export const isMonday = (dateString) => isIsoDate(dateString) && mondayOf(dateString) === dateString;

/** Semana lunes-domingo que inicia en weekStart. */
export const weekBounds = (weekStart) => ({ from: weekStart, to: addDays(weekStart, 6) });

export const validPeriod = (year, month) => Number.isInteger(year) && Number.isInteger(month)
  && year >= 2020 && year <= 2100 && month >= 1 && month <= 12;

export const monthBounds = (year, month) => ({
  from: `${year}-${String(month).padStart(2, '0')}-01`,
  to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
});

/** Lunes cuyo inicio cae dentro del mes (así se suma el what-if del mes: cada semana cuenta una vez). */
export const weekStartsInMonth = (year, month) => {
  const { from, to } = monthBounds(year, month);
  let monday = mondayOf(from);
  if (monday < from) monday = addDays(monday, 7);
  const weeks = [];
  for (; monday <= to; monday = addDays(monday, 7)) weeks.push(monday);
  return weeks;
};

/**
 * Periodo que cubre el what-if del mes: del lunes de la primera semana que inicia en el mes al domingo de la última.
 * El real que se compara contra el what-if se mide en este mismo periodo (puede terminar en el mes siguiente).
 */
export const whatIfSpan = (year, month) => {
  const weeks = weekStartsInMonth(year, month);
  return { from: weeks[0], to: addDays(weeks[weeks.length - 1], 6) };
};

// ---------- Ventanas permitidas ----------

const monthIndex = (year, month) => year * 12 + (month - 1);
/** Meses entre el periodo y el mes actual en México (negativo = pasado). */
export const monthOffset = (year, month, today) => monthIndex(year, month) - monthIndex(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
export const PERIOD_WINDOW = Object.freeze({ write: { before: 12, after: 1 }, read: { before: 24, after: 1 } }); // hacia adelante solo el próximo mes: no hay facturas futuras

/** null si el periodo está dentro de la ventana; si no, un mensaje amigable. */
export const periodWindowError = (year, month, today, kind = 'read') => {
  if (!validPeriod(year, month)) return 'Periodo inválido';
  const { before, after } = PERIOD_WINDOW[kind];
  const offset = monthOffset(year, month, today);
  if (offset < -before || offset > after) {
    return kind === 'write'
      ? `Solo se pueden modificar meses entre hace ${before} meses y el próximo mes`
      : `Solo se pueden consultar meses entre hace ${before} meses y dentro de ${after} meses`;
  }
  return null;
};

/** El mes ya terminó (hora de México): se considera cerrado aunque nadie lo haya cerrado. */
export const isPastMonth = (year, month, today) => monthOffset(year, month, today) < 0;

export const MAX_PAST_WEEKS = 26;
/** Semanas completas entre weekStart y la semana en curso (0 = en curso; negativo = futura). */
export const weeksAgo = (weekStart, today) => Math.round((Date.parse(`${mondayOf(today)}T12:00:00Z`) - Date.parse(`${weekStart}T12:00:00Z`)) / (7 * DAY_MS));

/** null si la semana es un lunes entre hace MAX_PAST_WEEKS semanas y la semana en curso. */
export const weekWindowError = (weekStart, today) => {
  if (!isMonday(weekStart)) return 'Selecciona una semana válida (inicia en lunes)';
  const ago = weeksAgo(weekStart, today);
  if (ago < 0) return 'Esa semana todavía no empieza';
  if (ago > MAX_PAST_WEEKS) return `Solo se pueden consultar o reabrir las últimas ${MAX_PAST_WEEKS} semanas`;
  return null;
};

// ---------- Reaperturas ----------

export const UNLOCK_DURATIONS = Object.freeze({
  '2h': 2 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '3d': 3 * 24 * 60 * 60 * 1000,
  open: null
});
export const DEFAULT_UNLOCK_DURATION = '24h';

/** Fecha de expiración (Date) para la duración elegida; null = hasta que un administrador la cierre. */
export const unlockExpiresAt = (duration, now = new Date()) => {
  const key = duration === undefined || duration === null || duration === '' ? DEFAULT_UNLOCK_DURATION : duration;
  if (!Object.prototype.hasOwnProperty.call(UNLOCK_DURATIONS, key)) {
    throw new RangeError('Duración de reapertura inválida');
  }
  const ms = UNLOCK_DURATIONS[key];
  return ms === null ? null : new Date(now.getTime() + ms);
};

/** Activa = no revocada y (sin expiración o expira en el futuro). */
export const isUnlockActive = (unlock, now = new Date()) => {
  if (!unlock || unlock.revoked_at) return false;
  if (unlock.expires_at === null || unlock.expires_at === undefined) return true;
  const expires = new Date(unlock.expires_at);
  return !Number.isNaN(expires.getTime()) && expires.getTime() > now.getTime();
};

/** De varias reaperturas, la activa que dura más (sin expiración gana). */
export const pickActiveUnlock = (unlocks = [], now = new Date()) => unlocks
  .filter((unlock) => isUnlockActive(unlock, now))
  .sort((a, b) => {
    if (!a.expires_at) return -1;
    if (!b.expires_at) return 1;
    return new Date(b.expires_at) - new Date(a.expires_at);
  })[0] || null;

const toIso = (value) => (value ? new Date(value).toISOString() : null);

/**
 * ¿Puede el vendedor modificar su forecast del mes? Cerrado si un admin lo cerró o si el mes ya terminó
 * (ended), salvo que tenga una reapertura activa.
 * @returns {{editable:boolean, state:'open'|'unlocked'|'closed', reason?:'locked'|'ended', until:string|null}}
 */
export const forecastEditState = ({ period, unlocks = [], now = new Date(), ended = false }) => {
  if (!period?.is_locked && !ended) return { editable: true, state: 'open', until: null };
  const unlock = pickActiveUnlock(unlocks, now);
  if (unlock) return { editable: true, state: 'unlocked', until: toIso(unlock.expires_at), unlockId: unlock.id };
  return { editable: false, state: 'closed', reason: period?.is_locked ? 'locked' : 'ended', until: null };
};

/**
 * ¿Puede el vendedor modificar su what-if de la semana? La semana en curso está abierta;
 * una semana pasada solo si un administrador la reabrió; las futuras todavía no se capturan.
 * @returns {{editable:boolean, state:'open'|'unlocked'|'closed'|'future', until:string|null}}
 */
export const whatIfEditState = ({ weekStart, today, unlocks = [], now = new Date() }) => {
  const currentWeek = mondayOf(today);
  if (weekStart === currentWeek) return { editable: true, state: 'open', until: null };
  if (weekStart > currentWeek) return { editable: false, state: 'future', until: null };
  const unlock = pickActiveUnlock(unlocks.filter((row) => String(row.week_start).slice(0, 10) === weekStart), now);
  if (unlock) return { editable: true, state: 'unlocked', until: toIso(unlock.expires_at), unlockId: unlock.id };
  return { editable: false, state: 'closed', until: null };
};

// ---------- Alcance por rol ----------

const hasPermission = (user, permission) => isSuperuser(user)
  || (user?.role === 'admin' && Array.isArray(user.permissions) && user.permissions.includes(permission));

/**
 * Qué puede hacer la cuenta en Forecast.
 * - vendedor vinculado a Odoo: solo lo suyo.
 * - admin con forecast.view: todo el equipo; si además tiene odoo_user_id, también "Mi captura".
 * - admin sin forecast.view pero con odoo_user_id: solo lo suyo.
 */
export const forecastAccess = (user) => {
  const isSeller = Boolean(user?.odoo_user_id) && ['admin', 'vendedor'].includes(user?.role);
  const canViewTeam = user?.role === 'admin' && hasPermission(user, 'forecast.view');
  const canManage = user?.role === 'admin' && hasPermission(user, 'forecast.manage');
  return { allowed: isSeller || canViewTeam, isSeller, canViewTeam, canManage };
};

/**
 * Vendedores (cuentas locales) que la vista puede leer.
 * @returns {{sellerIds:number[]|null, error?:string}} null = todos.
 */
export const resolveSellerScope = (user, access, requestedSellerId) => {
  const requested = Number.parseInt(requestedSellerId, 10) || null;
  if (access.canViewTeam) return { sellerIds: requested ? [requested] : null };
  if (requested && requested !== Number(user.id)) return { sellerIds: [], error: 'Solo puedes consultar tu propia información' };
  return { sellerIds: [Number(user.id)] };
};

// ---------- Vínculo vendedor-cliente ----------

/**
 * Une clientes asignados (res.partner.user_id) y clientes con alguna factura previa del vendedor.
 * @param {Array<{id:number,name:string,salespersonId:number|null,commercialId?:number|null,commercialName?:string|null}>} assigned
 * @param {Array<{sellerId:number,partnerId:number,partnerName:string}>} invoiced partnerId = partner comercial
 * @returns {Map<number, Map<number, {id:number,name:string,assigned:boolean,invoiced:boolean}>>} por odoo_user_id
 */
export const mergeSellerClientLinks = (assigned = [], invoiced = []) => {
  const bySeller = new Map();
  const add = (sellerId, partnerId, name, flag) => {
    if (!sellerId || !partnerId) return;
    if (!bySeller.has(sellerId)) bySeller.set(sellerId, new Map());
    const clients = bySeller.get(sellerId);
    const entry = clients.get(partnerId) || { id: partnerId, name: name || `Cliente ${partnerId}`, assigned: false, invoiced: false };
    entry[flag] = true;
    if (!entry.name || entry.name.startsWith('Cliente ')) entry.name = name || entry.name;
    clients.set(partnerId, entry);
  };
  assigned.forEach((partner) => {
    const id = partner.commercialId || partner.id;
    const name = partner.commercialId && partner.commercialId !== partner.id ? (partner.commercialName || partner.name) : partner.name;
    add(partner.salespersonId, id, name, 'assigned');
  });
  invoiced.forEach((row) => add(row.sellerId, row.partnerId, row.partnerName, 'invoiced'));
  return bySeller;
};

/**
 * Clientes sin asignación (regla del dueño): cliente comercial sin vendedor asignado en Odoo (ni él ni sus contactos)
 * y sin ninguna factura publicada de ningún vendedor. No es exclusivo: todos los vendedores pueden capturarlo.
 * La cobertura se calcula con los datos crudos de Odoo, no con las cuentas locales: un cliente asignado a un
 * usuario de Odoo sin cuenta en Verdemex sigue estando asignado.
 * @param {Array<{id,name,salespersonId,commercialId?,commercialName?}>} customers res.partner con customer_rank > 0
 * @param {Array<{salespersonId,id,commercialId?}>} assigned res.partner con user_id
 * @param {Array<{partnerId}>} invoiced pares vendedor/cliente comercial con facturas
 * @returns {Map<number,{id:number,name:string}>}
 */
export const computeUnassignedPool = ({ customers = [], assigned = [], invoiced = [] } = {}) => {
  const covered = new Set();
  const commercialOf = (row) => Number(row.commercialId || row.id);
  assigned.forEach((row) => { if (row.salespersonId) covered.add(commercialOf(row)); });
  customers.forEach((row) => { if (row.salespersonId) covered.add(commercialOf(row)); });
  invoiced.forEach((row) => { if (row.partnerId) covered.add(Number(row.partnerId)); });
  const pool = new Map();
  customers.forEach((row) => {
    const id = commercialOf(row);
    if (!id || covered.has(id) || pool.has(id)) return;
    const name = row.commercialId && Number(row.commercialId) !== Number(row.id) ? (row.commercialName || row.name) : row.name;
    pool.set(id, { id, name: name || `Cliente ${id}` });
  });
  return pool;
};

/**
 * "Clientes sin asignación" para la vista de equipo: todos los clientes sin vendedor asignado en Odoo, con quién
 * (si alguien) capturó forecast para cada uno. No son exclusivos: cada vendedor puede capturarlos y cada cantidad
 * cuenta por separado; duplicate marca los capturados por varios vendedores para que el admin los revise.
 * @param {Map<number,{id,name}>} pool
 * @param {Array<{seller_user_id,odoo_partner_id,amount,first_name?,last_name?}>} captures forecast del periodo (todos)
 */
export const listUnassignedClients = (pool, captures = []) => {
  const bySeller = new Map();
  captures.forEach((row) => {
    const id = Number(row.odoo_partner_id);
    if (!pool?.has(id)) return;
    if (!bySeller.has(id)) bySeller.set(id, []);
    bySeller.get(id).push({
      sellerUserId: Number(row.seller_user_id),
      name: `${row.first_name || ''} ${row.last_name || ''}`.trim() || `Vendedor ${row.seller_user_id}`,
      amount: Math.round((Number(row.amount) || 0) * 100) / 100
    });
  });
  const capturedTotal = (client) => client.capturedBy.reduce((total, capture) => total + (Number(capture.amount) || 0), 0);
  const clients = [...(pool?.values() || [])].map((client) => {
    const capturedBy = bySeller.get(client.id) || [];
    return { partnerId: client.id, name: client.name, capturedBy, duplicate: capturedBy.length > 1 };
  }).sort((x, y) => capturedTotal(y) - capturedTotal(x) || Number(y.duplicate) - Number(x.duplicate)
    || y.capturedBy.length - x.capturedBy.length || x.name.localeCompare(y.name, 'es') || x.partnerId - y.partnerId);
  return {
    total: clients.length,
    capturedCount: clients.filter((c) => c.capturedBy.length).length,
    duplicateCount: clients.filter((c) => c.duplicate).length,
    clients
  };
};

/**
 * ¿Puede el vendedor guardar una cantidad para este cliente?
 * Sí si está vinculado con él, si es un cliente sin asignación (abierto a todos), o si ya tiene una captura suya (así no queda un número
 * huérfano que no pueda corregir cuando el cliente pasa a otro vendedor).
 */
export const canCaptureClient = ({ links, pool, odooUserId, partnerId, ownPartnerIds = [] }) => {
  const id = Number(partnerId);
  return isClientLinked(links, odooUserId, id) || Boolean(pool?.has(id)) || [...ownPartnerIds].map(Number).includes(id);
};

export const isClientLinked = (links, odooUserId, partnerId) => Boolean(links?.get(Number(odooUserId))?.has(Number(partnerId)));

// ---------- Comparativos ----------

export const percent = (value, target) => (Number(target) > 0 ? Math.round((Number(value) / Number(target)) * 1000) / 10 : null);
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const invoiceClientId = (invoice) => invoice.commercialPartner?.id || invoice.customer?.id || null;
const invoiceClientName = (invoice) => invoice.commercialPartner?.name || invoice.customer?.name || null;

const sumBy = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

/**
 * Comparativos. realMonth = mes calendario (vs forecast). realWhatIf = mismo periodo que el what-if del mes
 * (semanas que inician en el mes, de lunes a domingo); si no se da, se usa realMonth.
 */
/**
 * G2: el % del compromiso compara solo lo facturado a clientes CON compromiso (what-if) contra ese compromiso;
 * lo facturado a clientes sin compromiso se reporta aparte (realWhatIfUncommitted) y no infla el porcentaje.
 */
/**
 * 4) Porcentajes comparables: el % del forecast usa solo lo facturado a clientes CON forecast
 * (realMonthComparable) y la semana solo lo facturado a clientes CON compromiso esa semana (realWeekCommitted).
 * Lo demás se informa aparte (realWithoutForecast, realWeekUncommitted). Sin esto, 4 de 79 clientes capturados
 * contra el real de los 79 daba 45,814%.
 */
export const compareTotals = ({
  forecast, whatIfMonth, realMonth, realWhatIf = realMonth, realWhatIfCommitted = realWhatIf,
  realMonthComparable = realMonth, whatIfWeek = 0, realWeek = 0, realWeekCommitted = realWeek
}) => ({
  forecast: round2(forecast),
  realMonthComparable: round2(realMonthComparable),
  realWithoutForecast: round2(realMonth - realMonthComparable),
  realWeekCommitted: round2(realWeekCommitted),
  realWeekUncommitted: round2(realWeek - realWeekCommitted),
  whatIfMonth: round2(whatIfMonth),
  realMonth: round2(realMonth),
  realWhatIf: round2(realWhatIf),
  realWhatIfCommitted: round2(realWhatIfCommitted),
  realWhatIfUncommitted: round2(realWhatIf - realWhatIfCommitted),
  whatIfWeek: round2(whatIfWeek),
  realWeek: round2(realWeek),
  gapForecast: round2(realMonthComparable - forecast),
  gapWhatIf: round2(realWhatIfCommitted - whatIfMonth),
  gapWeek: round2(realWeekCommitted - whatIfWeek),
  pctForecast: percent(realMonthComparable, forecast),
  pctWhatIf: percent(realWhatIfCommitted, whatIfMonth),
  pctWeek: percent(realWeekCommitted, whatIfWeek),
  whatIfVsForecast: percent(whatIfMonth, forecast)
});

/**
 * Bloque de un vendedor: clientes vinculados con forecast, what-if, real del mes y de la semana,
 * avance de captura y clientes faltantes.
 */
export const buildSellerBlock = ({
  seller, links, pool = new Map(), forecasts = [], whatIfMonth = [], whatIfWeek = [], invoicesMonth = [], invoicesWeek = [], invoicesWhatIf = null,
  includeClients = true, monthWeeks = []
}) => {
  const odooId = Number(seller.odoo_user_id);
  const sellerId = Number(seller.id);
  const sellerName = `${seller.first_name || ''} ${seller.last_name || ''}`.trim() || seller.email || `Vendedor ${sellerId}`;
  const mine = (row) => Number(row.seller_user_id) === sellerId;
  const myInvoice = (invoice) => Number(invoice.salesperson?.id) === odooId;
  const linked = links?.get(odooId) || new Map();
  const clients = new Map();
  const commitmentsByClient = new Map();
  const ensure = (partnerId, name, isLinked) => {
    const id = Number(partnerId);
    if (!clients.has(id)) {
      const link = linked.get(id);
      clients.set(id, {
        partnerId: id, sellerUserId: sellerId, name: link?.name || name || `Cliente ${id}`, linked: Boolean(link) || isLinked,
        sellerName,
        unassigned: !link && !isLinked && pool.has(id),
        assigned: Boolean(link?.assigned), invoicedBefore: Boolean(link?.invoiced),
        forecast: 0, hasForecast: false, whatIfWeek: 0, hasWhatIfWeek: false, whatIfMonth: 0, realMonth: 0, realWhatIf: 0, realWeek: 0,
        businessUnit: UNCLASSIFIED_BUSINESS_UNIT, businessAmounts: {}
      });
    }
    return clients.get(id);
  };
  linked.forEach((link) => ensure(link.id, link.name, true));
  forecasts.filter(mine).forEach((row) => { const c = ensure(row.odoo_partner_id, row.customer_name, false); c.forecast = Number(row.amount) || 0; c.hasForecast = true; });
  whatIfMonth.filter(mine).forEach((row) => {
    const id = Number(row.odoo_partner_id);
    ensure(id, row.customer_name, false).whatIfMonth += Number(row.amount) || 0;
    if (!commitmentsByClient.has(id)) commitmentsByClient.set(id, []);
    commitmentsByClient.get(id).push({ weekStart: String(row.week_start).slice(0, 10), amount: Number(row.amount) || 0 });
  });
  whatIfWeek.filter(mine).forEach((row) => { const c = ensure(row.odoo_partner_id, row.customer_name, false); c.whatIfWeek = Number(row.amount) || 0; c.hasWhatIfWeek = true; });
  // Una factura del vendedor vincula al cliente por definición (aunque la caché de vínculos aún no lo tenga).
  invoicesMonth.filter(myInvoice).forEach((invoice) => {
    const id = invoiceClientId(invoice);
    if (!id) return;
    const client = ensure(id, invoiceClientName(invoice), true);
    client.realMonth += Number(invoice.untaxed) || 0;
    Object.entries(invoice.businessAmounts || {}).forEach(([unit, amount]) => {
      const canonical = canonicalBusinessUnit(unit);
      client.businessAmounts[canonical] = (Number(client.businessAmounts[canonical]) || 0) + (Number(amount) || 0);
    });
  });
  invoicesWeek.filter(myInvoice).forEach((invoice) => { const id = invoiceClientId(invoice); if (id) ensure(id, invoiceClientName(invoice), true).realWeek += Number(invoice.untaxed) || 0; });
  (invoicesWhatIf || invoicesMonth).filter(myInvoice).forEach((invoice) => { const id = invoiceClientId(invoice); if (id) ensure(id, invoiceClientName(invoice), true).realWhatIf += Number(invoice.untaxed) || 0; });

  const rows = [...clients.values()].map((client) => {
    const commitments = [...(commitmentsByClient.get(client.partnerId) || [])].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
    const classified = BUSINESS_UNITS.map((unit, index) => ({ unit, index, amount: Number(client.businessAmounts[unit]) || 0 }))
      .sort((a, b) => b.amount - a.amount || a.index - b.index);
    const businessUnit = classified[0]?.amount > 0 ? classified[0].unit : UNCLASSIFIED_BUSINESS_UNIT;
    return {
    ...client, businessUnit,
    forecast: round2(client.forecast), whatIfMonth: round2(client.whatIfMonth), whatIfWeek: round2(client.whatIfWeek),
    realMonth: round2(client.realMonth), realWhatIf: round2(client.realWhatIf), realWeek: round2(client.realWeek),
    businessAmounts: Object.fromEntries(Object.entries(client.businessAmounts).map(([unit, amount]) => [unit, round2(amount)])),
    latestWhatIf: round2(commitments[0]?.amount || 0), latestWhatIfWeek: commitments[0]?.weekStart || null,
    previousWhatIf: round2(commitments[1]?.amount || 0), hasPreviousWhatIf: commitments.length > 1,
    whatIfChange: commitments.length > 1 ? round2(commitments[0].amount - commitments[1].amount) : null,
    pctForecast: percent(client.realMonth, client.forecast), pctWeek: percent(client.realWeek, client.whatIfWeek)
  }; }).sort((a, b) => Number(a.hasForecast) - Number(b.hasForecast) || a.name.localeCompare(b.name, 'es'));
  // Avance n de m: clientes vinculados + cualquier cliente que el vendedor ya capturó (p. ej. uno sin asignación).
  // Los clientes sin asignación que el vendedor no ha capturado no cuentan.
  const hasOwnEntry = (row) => row.hasForecast || row.hasWhatIfWeek || row.whatIfMonth > 0;
  const linkedRows = rows.filter((row) => row.linked || hasOwnEntry(row));
  const missing = linkedRows.filter((row) => !row.hasForecast);
  const totals = compareTotals({
    forecast: sumBy(rows, 'forecast'), whatIfMonth: sumBy(rows, 'whatIfMonth'), realMonth: sumBy(rows, 'realMonth'),
    realWhatIf: sumBy(rows, 'realWhatIf'), realWhatIfCommitted: sumBy(rows.filter((row) => row.whatIfMonth > 0), 'realWhatIf'), whatIfWeek: sumBy(rows, 'whatIfWeek'), realWeek: sumBy(rows, 'realWeek'),
    realMonthComparable: sumBy(rows.filter((row) => row.hasForecast), 'realMonth'),
    realWeekCommitted: sumBy(rows.filter((row) => row.hasWhatIfWeek), 'realWeek')
  });
  totals.latestWhatIf = round2(sumBy(rows, 'latestWhatIf'));
  // 3) Serie por semana del mes (gráfica): compromiso vs facturado a esos mismos clientes en esa semana.
  const weeks = monthWeeks.map((weekStart) => {
    const commitments = whatIfMonth.filter((row) => mine(row) && String(row.week_start).slice(0, 10) === weekStart);
    const committedIds = new Set(commitments.map((row) => Number(row.odoo_partner_id)));
    const invoices = (invoicesWhatIf || invoicesMonth).filter((invoice) => myInvoice(invoice) && mondayOf(invoice.invoiceDate) === weekStart);
    const real = invoices.reduce((t, invoice) => t + (Number(invoice.untaxed) || 0), 0);
    const realCommitted = invoices.filter((invoice) => committedIds.has(Number(invoiceClientId(invoice))))
      .reduce((t, invoice) => t + (Number(invoice.untaxed) || 0), 0);
    return { weekStart, whatIf: round2(sumBy(commitments, 'amount')), real: round2(real), realCommitted: round2(realCommitted) };
  });
  const businessUnits = [...BUSINESS_UNITS, UNCLASSIFIED_BUSINESS_UNIT].map((name) => {
    const unitRows = rows.filter((row) => row.businessUnit === name);
    const clientRows = rows.filter((row) => {
      const amountInUnit = Number(row.businessAmounts?.[name]) || 0;
      const hasAnyActualUnit = Object.values(row.businessAmounts || {}).some((amount) => (Number(amount) || 0) !== 0);
      return amountInUnit !== 0 || (!hasAnyActualUnit && row.businessUnit === name);
    });
    return {
      name,
      clients: clientRows.length,
      forecast: round2(sumBy(unitRows, 'forecast')),
      actual: round2(rows.reduce((total, row) => total + (Number(row.businessAmounts?.[name]) || 0), 0)),
      whatIf: round2(sumBy(unitRows, 'latestWhatIf'))
    };
  }).map((unit) => ({
    ...unit,
    pctActual: percent(unit.actual, unit.forecast), pctWhatIf: percent(unit.whatIf, unit.forecast), delta: round2(unit.actual - unit.forecast)
  }));
  return {
    sellerUserId: sellerId,
    odooUserId: odooId,
    name: sellerName,
    role: seller.role,
    totals,
    weeks,
    businessUnits,
    completeness: {
      captured: linkedRows.length - missing.length,
      total: linkedRows.length,
      weekCaptured: linkedRows.filter((row) => row.hasWhatIfWeek).length,
      pct: percent(linkedRows.length - missing.length, linkedRows.length)
    },
    missingCount: missing.length,
    missing: missing.slice(0, includeClients ? missing.length : 5).map(({ partnerId, name }) => ({ partnerId, name })),
    clients: includeClients ? rows : undefined,
    // Clientes sin asignación que este vendedor aún no captura (se muestran aparte; no cuentan en su avance).
    unassignedAvailable: includeClients ? [...pool.values()].filter((client) => !clients.has(client.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')).map(({ id, name }) => ({ partnerId: id, name })) : undefined
  };
};

export const buildTeamTotals = (blocks) => {
  const totals = compareTotals({
    forecast: blocks.reduce((t, b) => t + b.totals.forecast, 0),
    whatIfMonth: blocks.reduce((t, b) => t + b.totals.whatIfMonth, 0),
    realMonth: blocks.reduce((t, b) => t + b.totals.realMonth, 0),
    realWhatIf: blocks.reduce((t, b) => t + b.totals.realWhatIf, 0),
    realWhatIfCommitted: blocks.reduce((t, b) => t + b.totals.realWhatIfCommitted, 0),
    realMonthComparable: blocks.reduce((t, b) => t + b.totals.realMonthComparable, 0),
    whatIfWeek: blocks.reduce((t, b) => t + b.totals.whatIfWeek, 0),
    realWeek: blocks.reduce((t, b) => t + b.totals.realWeek, 0),
    realWeekCommitted: blocks.reduce((t, b) => t + b.totals.realWeekCommitted, 0)
  });
  totals.latestWhatIf = round2(blocks.reduce((sum, block) => sum + (Number(block.totals.latestWhatIf) || 0), 0));
  const weeks = (blocks[0]?.weeks || []).map((week, index) => ({
    weekStart: week.weekStart,
    whatIf: round2(blocks.reduce((t, b) => t + (b.weeks?.[index]?.whatIf || 0), 0)),
    real: round2(blocks.reduce((t, b) => t + (b.weeks?.[index]?.real || 0), 0)),
    realCommitted: round2(blocks.reduce((t, b) => t + (b.weeks?.[index]?.realCommitted || 0), 0))
  }));
  const captured = blocks.reduce((t, b) => t + b.completeness.captured, 0);
  const total = blocks.reduce((t, b) => t + b.completeness.total, 0);
  const businessUnits = [...BUSINESS_UNITS, UNCLASSIFIED_BUSINESS_UNIT].map((name) => {
    const units = blocks.map((block) => block.businessUnits?.find((unit) => unit.name === name)).filter(Boolean);
    const forecast = round2(sumBy(units, 'forecast'));
    const actual = round2(sumBy(units, 'actual'));
    const whatIf = round2(sumBy(units, 'whatIf'));
    return {
      name, clients: units.reduce((sum, unit) => sum + (Number(unit.clients) || 0), 0), forecast, actual, whatIf,
      pctActual: percent(actual, forecast), pctWhatIf: percent(whatIf, forecast), delta: round2(actual - forecast)
    };
  });
  const clients = blocks.flatMap((block) => block.clients || []);
  return {
    ...totals, weeks, businessUnits, clients,
    completeness: { captured, total, pct: percent(captured, total), sellersComplete: blocks.filter((b) => b.completeness.total > 0 && b.missingCount === 0).length, sellers: blocks.length }
  };
};

// ---------- Validación de capturas ----------

export const MAX_BULK_ENTRIES = 500;
export const MAX_AMOUNT = 1e13;

/**
 * Normaliza capturas [{partnerId, amount}] (una sola o en lote).
 * @returns {{entries:Array<{partnerId:number,amount:number}>, error?:string}}
 */
const POSITIVE_INT = /^[1-9]\d{0,9}$/;
const NUMERIC_TEXT = /^\d+(\.\d+)?$/;
/** Solo enteros positivos (número entero o texto de dígitos); rechaza '12abc', 1.5, true, etc. */
const toPartnerId = (value) => {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value === 'string' && POSITIVE_INT.test(value.trim())) return Number(value.trim());
  return null;
};
/** Solo un número finito o un texto numérico no vacío; rechaza null, true, [], {}, ''. */
const toAmount = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && NUMERIC_TEXT.test(value.trim())) return Number(value.trim());
  return null;
};

/**
 * Normaliza capturas [{partnerId, amount}] (una sola o en lote).
 * @returns {{entries:Array<{partnerId:number,amount:number}>, error?:string}}
 */
export const normalizeEntries = (body = {}) => {
  const raw = Array.isArray(body?.entries) ? body.entries : [{ partnerId: body?.partnerId, amount: body?.amount }];
  if (!raw.length) return { entries: [], error: 'No hay cantidades para guardar' };
  if (raw.length > MAX_BULK_ENTRIES) return { entries: [], error: `Guarda como máximo ${MAX_BULK_ENTRIES} clientes a la vez` };
  const seen = new Map();
  for (const item of raw) {
    const partnerId = toPartnerId(item?.partnerId);
    const amount = toAmount(item?.amount);
    if (!partnerId || amount === null || amount < 0 || amount >= MAX_AMOUNT) {
      return { entries: [], error: 'Cada cliente necesita una cantidad válida (0 o mayor)' };
    }
    seen.set(partnerId, Math.round(amount * 100) / 100);
  }
  return { entries: [...seen].map(([partnerId, amount]) => ({ partnerId, amount })) };
};

/**
 * Meses completos (sin repetir, ordenados) que cubren varios rangos de fechas.
 * Así el mes, el periodo del what-if y la semana elegida comparten consultas y caché aunque estén lejos entre sí,
 * sin pedir los meses intermedios (un solo rango mínimo-máximo podía abarcar ~25 meses).
 */
export const monthsCovering = (ranges = []) => {
  const months = new Map();
  for (const range of ranges) {
    if (!range || !isIsoDate(range.from) || !isIsoDate(range.to) || range.from > range.to) continue;
    for (let cursor = `${range.from.slice(0, 7)}-01`; cursor <= range.to;) {
      const [y, m] = cursor.split('-').map(Number);
      months.set(cursor, { from: cursor, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) });
      cursor = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    }
  }
  return [...months.values()].sort((a, b) => (a.from < b.from ? -1 : 1));
};

export const inAnyRange = (date, ranges = []) => ranges.some((r) => r && date >= r.from && date <= r.to);

/**
 * Semanas que se pueden consultar con un mes: la semana en curso o una semana del periodo what-if del mes
 * (y siempre dentro de las últimas MAX_PAST_WEEKS). Evita combinar un mes con una semana lejana.
 */
export const dashboardWeekError = (weekStart, year, month, today) => {
  const windowError = weekWindowError(weekStart, today);
  if (windowError) return windowError;
  if (weekStart === mondayOf(today) || weekStartsInMonth(year, month).includes(weekStart)) return null;
  return 'Esa semana no pertenece al mes seleccionado';
};

const clampTo = (range, today) => (range ? { from: range.from, to: range.to > today ? today : range.to } : null);
/** Rangos de facturas del tablero (mes calendario, periodo what-if, semana), recortados a hoy: no hay facturas futuras. */
export const invoiceRangesFor = ({ year, month, weekStart, today }) => {
  const calendar = clampTo(monthBounds(year, month), today);
  const whatIf = clampTo(whatIfSpan(year, month), today);
  const week = clampTo(weekBounds(weekStart), today);
  return { calendar, whatIf, week, list: [calendar, whatIf, week].filter((r) => r.from <= r.to) };
};
export const MAX_INVOICE_MONTHS = 4;

/** G1: nombres (solo nombres) de quienes pueden reabrir el forecast: forecast.manage o la cuenta principal. */
export const forecastManagerNames = (admins = []) => admins
  .filter((admin) => forecastAccess(admin).canManage)
  .map((admin) => `${admin.first_name || ''} ${admin.last_name || ''}`.trim())
  .filter(Boolean);

/**
 * 2) Alcance del tablero. La captura propia ("Registrar" y "Solo lo mío") SIEMPRE es la cuenta que hace la
 * petición (nunca se suma a otros vendedores); el equipo solo existe para quien tiene forecast.view.
 * Un admin sin vínculo con Odoo no tiene captura propia (self = null).
 */
export const dashboardScope = ({ user, access, allSellers = [], requestedSellerId = null }) => {
  const scope = resolveSellerScope(user, access, requestedSellerId);
  if (scope.error) return { error: scope.error, status: 403 };
  const team = access.canViewTeam ? allSellers.filter((s) => !scope.sellerIds || scope.sellerIds.includes(Number(s.id))) : [];
  const self = access.isSeller ? (allSellers.find((s) => Number(s.id) === Number(user.id)) || user) : null;
  if (access.canViewTeam && scope.sellerIds && !team.length) return { error: 'No encontramos a ese vendedor', status: 404 };
  const readIds = [...new Set([...team, ...(self ? [self] : [])].map((s) => Number(s.id)))];
  return { team, self, readIds, filtered: Boolean(scope.sellerIds) };
};

export const SESSION_CHANGED = 'Tu sesión cambió en otra pestaña (entraste con otra cuenta). Recarga la página para capturar con la cuenta correcta.';
/** 2) Si la pantalla cree ser otra cuenta (otra pestaña cambió la sesión), la captura se rechaza. */
export const sessionMismatch = (user, expectedUserId) => (
  expectedUserId !== undefined && expectedUserId !== null && expectedUserId !== '' && Number(expectedUserId) !== Number(user?.id)
);
