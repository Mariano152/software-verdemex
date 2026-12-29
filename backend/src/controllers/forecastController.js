import { auditLogModel } from '../models/auditLogModel.js';
import { forecastModel } from '../models/forecastModel.js';
import { forecastQuantityReport, plantSummary, productNameKey } from '../utils/forecastQuantityReport.js';
import { odooService } from '../services/odooService.js';
import {
  MAX_PAST_WEEKS, buildSellerBlock, buildTeamTotals, canCaptureClient, computeUnassignedPool, forecastEditState, isPastMonth,
  SESSION_CHANGED, dashboardScope, dashboardWeekError, forecastManagerNames, sessionMismatch, invoiceRangesFor, isIsoDate, listUnassignedClients, mergeSellerClientLinks, mexicoDate, mondayOf, monthBounds, normalizeEntries, periodWindowError,
  pickActiveUnlock, unlockExpiresAt, weekBounds, weekStartsInMonth, weekWindowError, whatIfEditState, whatIfSpan
} from '../utils/forecastRules.js';

const integer = (value) => Number.parseInt(value, 10);
const pad = (value) => String(value).padStart(2, '0');
const fullName = (row) => `${row?.first_name || ''} ${row?.last_name || ''}`.trim();
const addDays = (date, days) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const monthKey = (year, month) => `${year}-${String(month).padStart(2, '0')}`;
const shiftMonth = (year, month, offset) => {
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
};
const comparisonWeeks = (from, to) => {
  const weeks = [];
  for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) {
    if (addDays(monday, 6) >= from) weeks.push(monday);
  }
  return weeks;
};
const invoicePartnerId = (row) => Number(row.commercialPartner?.id || row.customer?.id) || null;

const decorateHistory = ({ block, seller, historyForecasts, rangeWhatIf, rangeInvoices, rangeWeeks, previousMonths, captureWeekStart }) => {
  if (!block?.clients) return block;
  const sellerId = Number(seller.id);
  const odooId = Number(seller.odoo_user_id);
  const forecastRows = historyForecasts.filter((row) => Number(row.seller_user_id) === sellerId);
  const whatIfRows = rangeWhatIf.filter((row) => Number(row.seller_user_id) === sellerId);
  const invoices = rangeInvoices.filter((row) => Number(row.salesperson?.id) === odooId);
  const forecastByClientMonth = new Map(forecastRows.map((row) => [`${Number(row.odoo_partner_id)}:${monthKey(row.year, row.month)}`, Number(row.amount) || 0]));
  const whatIfByClientWeek = new Map(whatIfRows.map((row) => [`${Number(row.odoo_partner_id)}:${String(row.week_start).slice(0, 10)}`, Number(row.amount) || 0]));
  const actualByClientWeek = new Map();
  invoices.forEach((invoice) => {
    const id = invoicePartnerId(invoice);
    if (!id) return;
    const key = `${id}:${mondayOf(invoice.invoiceDate)}`;
    actualByClientWeek.set(key, (actualByClientWeek.get(key) || 0) + (Number(invoice.untaxed) || 0));
  });
  block.clients.forEach((client) => {
    const id = Number(client.partnerId);
    client.forecastHistory = previousMonths.map(({ year, month }) => ({
      year, month, amount: forecastByClientMonth.get(`${id}:${monthKey(year, month)}`) || 0
    }));
    client.whatIfHistory = [-3, -2, -1].map((offset) => {
      const historyWeek = addDays(captureWeekStart, offset * 7);
      return { weekStart: historyWeek, amount: whatIfByClientWeek.get(`${id}:${historyWeek}`) || 0 };
    });
    client.weeklyComparison = rangeWeeks.map((weekStart) => {
      const weekEnd = addDays(weekStart, 6);
      let forecast = 0;
      for (let date = weekStart; date <= weekEnd; date = addDays(date, 1)) {
        const key = date.slice(0, 7);
        const [dayYear, dayMonth] = key.split('-').map(Number);
        const daysInMonth = new Date(Date.UTC(dayYear, dayMonth, 0)).getUTCDate();
        // Prorrateo diario: cada día de la semana recibe 1/n de su forecast mensual.
        // Si una semana cruza de mes, suma la parte diaria correspondiente de ambos meses.
        forecast += (forecastByClientMonth.get(`${id}:${key}`) || 0) / daysInMonth;
      }
      return {
        weekStart,
        forecast: Math.round(forecast * 100) / 100,
        whatIf: whatIfByClientWeek.get(`${id}:${weekStart}`) || 0,
        actual: Math.round((actualByClientWeek.get(`${id}:${weekStart}`) || 0) * 100) / 100
      };
    });
  });
  block.comparison = { weeks: rangeWeeks };
  return block;
};
/** Primer lunes que todavía se puede consultar o reabrir (ventana de semanas). */
const minWeekFor = (today) => addDays(mondayOf(today), -7 * MAX_PAST_WEEKS);
// Limita la lista enviada (el total se conserva) para no inflar la respuesta.
const capList = (summary, max) => ({ ...summary, clients: summary.clients.slice(0, max), truncated: summary.clients.length > max });
const ODOO_LINKS_ERROR = 'No pudimos verificar tus clientes en Odoo. Intenta de nuevo en unos minutos.';

const UOMS = [
  ['t', 'Toneladas'], ['kg', 'Kilogramos'], ['g', 'Gramos'], ['l', 'Litros'], ['ml', 'Mililitros'],
  ['m3', 'Metros cúbicos'], ['pza', 'Piezas'], ['caja', 'Cajas'], ['saco', 'Sacos'],
  ['tarima', 'Tarimas'], ['rollo', 'Rollos'], ['m', 'Metros'], ['otro', 'Otro']
].map(([code, name]) => ({ code, name }));
const productNumber = (value, decimals) => {
  if (!['number', 'string'].includes(typeof value) || !new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`).test(String(value))) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 999999999999 ? Number(number.toFixed(decimals)) : null;
};
const normalizeProductEntries = (body) => {
  if (!Array.isArray(body.entries) || !body.entries.length || body.entries.length > 500) return { error: 'Envía entre 1 y 500 productos' };
  const entries = [];
  for (const row of body.entries) {
    const clientProductId = integer(row?.clientProductId);
    if (clientProductId && row.remove === true) {
      entries.push({ clientProductId, remove: true });
      continue;
    }
    const quantity = productNumber(row?.quantity, 6);
    const unitPrice = productNumber(row?.unitPrice, 6);
    if (!clientProductId || quantity === null || unitPrice === null || quantity * unitPrice > 999999999999) {
      return { error: 'Cada producto requiere cantidad y precio unitario válidos. Verifica que el importe esté dentro del límite.' };
    }
    entries.push({ clientProductId, quantity: String(row.quantity), unitPrice: String(row.unitPrice) });
  }
  return { entries };
};
const attachProducts = (block, products, forecastRows, whatIfRows) => {
  if (!block?.clients) return block;
  const sellerId = Number(block.sellerUserId);
  const forecasts = new Map(forecastRows.filter((row) => Number(row.seller_user_id) === sellerId).map((row) => [Number(row.client_product_id), row]));
  const whatIfs = new Map(whatIfRows.filter((row) => Number(row.seller_user_id) === sellerId).map((row) => [Number(row.client_product_id), row]));
  const byClient = new Map();
  products.filter((row) => Number(row.seller_user_id) === sellerId).forEach((row) => {
    const forecast = forecasts.get(Number(row.id));
    const whatIf = whatIfs.get(Number(row.id));
    const item = {
      id: Number(row.id), source: row.source, odooProductId: row.odoo_product_id ? Number(row.odoo_product_id) : null,
      archived: !row.active,
      name: row.product_name, uomCode: row.uom_code, uomName: row.uom_name, plantCode: row.plant_code || null, plantName: row.plant_name || null,
      forecastUnitPrice: forecast?.unit_price ?? null, whatIfUnitPrice: whatIf?.unit_price ?? null,
      forecastQuantity: Number(forecast?.quantity) || 0, forecastAmount: Number(forecast?.amount) || 0, hasForecast: Boolean(forecast),
      whatIfQuantity: Number(whatIf?.quantity) || 0, whatIfAmount: Number(whatIf?.amount) || 0, hasWhatIf: Boolean(whatIf)
    };
    if (item.archived && !forecast && !whatIf) return;
    const partnerId = Number(row.odoo_partner_id);
    if (!byClient.has(partnerId)) byClient.set(partnerId, []);
    byClient.get(partnerId).push(item);
  });
  for (const client of [...block.clients, ...(block.unassignedAvailable || [])]) {
    client.products = byClient.get(Number(client.partnerId)) || [];
  }
  return block;
};
const namesForProductCapture = async (user, entries, { periodId, weekStart }) => {
  const products = await forecastModel.listClientProducts([Number(user.id)]);
  const byId = new Map(products.map((product) => [Number(product.id), Number(product.odoo_partner_id)]));
  const ids = entries.map((entry) => byId.get(entry.clientProductId));
  if (ids.some((id) => !id)) return { status: 403, error: 'Producto no disponible' };
  const sellerIds = [Number(user.id)];
  const existing = periodId != null
    ? await forecastModel.listForecasts(periodId, sellerIds)
    : await forecastModel.listWhatIf(weekStart, weekStart, sellerIds);
  const named = await attachLinkedNames(user, [...new Set(ids)].map((partnerId) => ({ partnerId, amount: 0 })), existing);
  if (named.error) return named;
  return { names: new Map(named.entries.map((entry) => [entry.partnerId, entry.customerName])) };
};
/**
 * Bitácora (middleware/auditLogger.js): resumen con el actor (lo agrega el logger), el vendedor afectado
 * y el periodo/semana. No incluye cantidades.
 */
const audit = (res, { title, entityId = null, details }) => {
  res.locals.audit = { title, entityId, details };
};

// Vínculos vendedor-cliente ya unidos, reutilizados mientras Odoo devuelva la misma copia en caché.
let mergedLinks = { key: null, map: null, pool: new Map() };
const loadLinks = async () => {
  const value = await odooService.getSellerClientLinks();
  if (mergedLinks.key !== value.fetchedAt) {
    mergedLinks = {
      key: value.fetchedAt,
      map: mergeSellerClientLinks(value.assigned, value.invoiced),
      pool: computeUnassignedPool({ customers: value.customers, assigned: value.assigned, invoiced: value.invoiced })
    };
  }
  return { map: mergedLinks.map, pool: mergedLinks.pool, stale: Boolean(value.stale), fetchedAt: value.fetchedAt };
};
const safe = async (promise) => {
  try { return await promise; } catch (error) {
    console.error('Forecast: Odoo no disponible:', error.message);
    return null;
  }
};

const formatUnlock = (row) => row && ({
  id: Number(row.id),
  type: row.type,
  sellerUserId: Number(row.seller_user_id),
  sellerName: fullName(row) || null,
  periodId: row.period_id ? Number(row.period_id) : undefined,
  weekStart: row.week_start || undefined,
  grantedAt: row.granted_at,
  grantedByName: fullName({ first_name: row.granted_by_first_name, last_name: row.granted_by_last_name }) || null,
  expiresAt: row.expires_at || null
});

const readPeriod = (source, today) => ({
  year: integer(source.year) || integer(today.slice(0, 4)),
  month: integer(source.month) || integer(today.slice(5, 7))
});

/** Prepara y valida una captura propia (forecast o what-if). Devuelve { error, status } o { entries }. */
const prepareOwnEntries = (req) => {
  const user = req.authUser;
  if (sessionMismatch(user, req.body.expectedUserId)) return { status: 409, error: SESSION_CHANGED };
  if (!req.forecastAccess.isSeller) {
    return { status: 403, error: 'Tu cuenta no está vinculada con un vendedor de Odoo, así que no tiene clientes para capturar.' };
  }
  if (req.body.sellerUserId !== undefined && req.body.sellerUserId !== null && req.body.sellerUserId !== ''
    && integer(req.body.sellerUserId) !== Number(user.id)) {
    return { status: 403, error: 'Solo puedes capturar las cantidades de tus propios clientes.' };
  }
  const { entries, error } = normalizeEntries(req.body);
  if (error) return { status: 400, error };
  return { entries };
};

/**
 * Verifica que todos los clientes estén vinculados con el vendedor (o sin asignación, o ya capturados por él)
 * y les pone el nombre de Odoo. Si Odoo no responde, solo se aceptan clientes que el vendedor ya tenía capturados.
 */
const attachLinkedNames = async (user, entries, existingRows = []) => {
  const existing = new Map(existingRows.map((row) => [Number(row.odoo_partner_id), row.customer_name]));
  let links;
  try { links = await loadLinks(); } catch (error) {
    console.error('Forecast: no se pudieron cargar vínculos de Odoo:', error.message);
    if (entries.every((entry) => existing.has(entry.partnerId))) {
      return { entries: entries.map((entry) => ({ ...entry, customerName: existing.get(entry.partnerId) })) };
    }
    return { status: 503, error: ODOO_LINKS_ERROR };
  }
  const clients = links.map.get(Number(user.odoo_user_id)) || new Map();
  const unknown = entries.filter((entry) => !canCaptureClient({
    links: links.map, pool: links.pool, odooUserId: user.odoo_user_id, partnerId: entry.partnerId, ownPartnerIds: existing.keys()
  }));
  if (unknown.length) {
    return { status: 403, error: 'Uno o más clientes no están vinculados contigo en Odoo. Actualiza la página e inténtalo de nuevo.' };
  }
  const nameOf = (id) => clients.get(id)?.name || links.pool.get(id)?.name || existing.get(id) || `Cliente ${id}`;
  return { entries: entries.map((entry) => ({ ...entry, customerName: nameOf(entry.partnerId) })) };
};

export const forecastController = {
  // Compatibilidad: catálogo de clientes visibles y vendedores.
  async catalog(req, res, next) {
    try {
      const access = req.forecastAccess;
      const sellers = await forecastModel.listSellers();
      let customers = [];
      try {
        const links = await loadLinks();
        const ids = access.canViewTeam ? sellers.map((s) => Number(s.odoo_user_id)) : [Number(req.authUser.odoo_user_id)];
        const unique = new Map();
        ids.forEach((odooId) => (links.map.get(odooId) || new Map()).forEach((client) => {
          if (!unique.has(client.id)) unique.set(client.id, { id: client.id, name: client.name, salespersonIds: [] });
          unique.get(client.id).salespersonIds.push(odooId);
        }));
        customers = [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
      } catch (error) {
        console.error('Forecast: catálogo sin Odoo:', error.message);
      }
      const [products, plants] = await Promise.all([safe(odooService.getForecastProducts()), safe(odooService.getForecastPlants())]);
      const manualProducts = await forecastModel.listManualProductNames();
      res.json({
        customers,
        sellers: access.canViewTeam ? sellers : sellers.filter((row) => Number(row.id) === Number(req.authUser.id)),
        products: products || [],
        manualProducts: [...new Map(manualProducts.map((name) => [productNameKey(name), name])).values()],
        plants: plants || [],
        uoms: UOMS
      });
    } catch (error) { next(error); }
  },

  async dashboard(req, res, next) {
    try {
      const user = req.authUser;
      const access = req.forecastAccess;
      const today = mexicoDate();
      const currentWeek = mondayOf(today);
      const { year, month } = readPeriod(req.query, today);
      const periodError = periodWindowError(year, month, today, 'read');
      if (periodError) return res.status(400).json({ error: periodError });
      const defaultRange = monthBounds(year, month);
      const rangeFrom = req.query.from ? String(req.query.from) : defaultRange.from;
      const rangeTo = req.query.to ? String(req.query.to) : defaultRange.to;
      if (!isIsoDate(rangeFrom) || !isIsoDate(rangeTo) || rangeFrom > rangeTo) {
        return res.status(400).json({ error: 'Selecciona un rango de fechas válido' });
      }
      const fromMonthIndex = Number(rangeFrom.slice(0, 4)) * 12 + Number(rangeFrom.slice(5, 7));
      const toMonthIndex = Number(rangeTo.slice(0, 4)) * 12 + Number(rangeTo.slice(5, 7));
      if (toMonthIndex - fromMonthIndex > 3) return res.status(400).json({ error: 'El comparativo puede abarcar hasta 4 meses calendario' });
      const weekStart = req.query.week ? String(req.query.week) : currentWeek;
      const weekError = dashboardWeekError(weekStart, year, month, today);
      if (weekError) return res.status(400).json({ error: weekError });

      const allSellers = await forecastModel.listSellers();
      const scope = dashboardScope({ user, access, allSellers, requestedSellerId: req.query.sellerUserId });
      if (scope.error) return res.status(scope.status).json({ error: scope.error });
      const { team, self, readIds } = scope;
      const unlockIds = access.canViewTeam ? null : readIds;

      // Solo lectura: nunca crea el periodo.
      const period = await forecastModel.findPeriod(year, month);
      const ended = isPastMonth(year, month, today);
      const calendar = monthBounds(year, month);
      const monthWeeks = weekStartsInMonth(year, month);
      const span = whatIfSpan(year, month);
      const week = weekBounds(weekStart);
      // Rangos separados y recortados a hoy: Odoo solo recibe los meses que tocan (máximo MAX_INVOICE_MONTHS).
      const invoiceRanges = invoiceRangesFor({ year, month, weekStart, today });
      const previousMonths = [-3, -2, -1].map((offset) => shiftMonth(year, month, offset));
      const historyStart = `${monthKey(previousMonths[0].year, previousMonths[0].month)}-01`;
      const historyEnd = rangeTo > defaultRange.to ? rangeTo : defaultRange.to;
      const rangeWeeks = comparisonWeeks(rangeFrom, rangeTo);
      const whatIfHistoryStart = addDays(weekStart, -21);
      const whatIfReadStart = whatIfHistoryStart < rangeWeeks[0] ? whatIfHistoryStart : rangeWeeks[0];
      const comparisonInvoiceTo = rangeTo > today ? today : rangeTo;
      const [forecasts, whatIfMonth, whatIfWeek, forecastUnlocks, whatIfUnlocks, links, invoices, historyForecasts, rangeWhatIf, comparisonInvoices, clientProducts, productForecasts, productWhatIfs, plantTargets, productHistory] = await Promise.all([
        forecastModel.listForecasts(period?.id, readIds),
        forecastModel.listWhatIf(monthWeeks[0], monthWeeks[monthWeeks.length - 1], readIds),
        forecastModel.listWhatIf(weekStart, weekStart, readIds),
        forecastModel.listActiveForecastUnlocks(period?.id, unlockIds),
        forecastModel.listActiveWhatIfUnlocks(unlockIds, minWeekFor(today)),
        safe(loadLinks()),
        safe(odooService.getInvoicesForRanges(invoiceRanges.list)),
        forecastModel.listForecastsBetween(historyStart < rangeFrom ? historyStart : rangeFrom, historyEnd, readIds),
        forecastModel.listWhatIf(whatIfReadStart, rangeWeeks[rangeWeeks.length - 1] > weekStart ? rangeWeeks[rangeWeeks.length - 1] : weekStart, readIds),
        rangeFrom <= comparisonInvoiceTo ? safe(odooService.getInvoicesForRange({ from: rangeFrom, to: comparisonInvoiceTo })) : Promise.resolve({ orders: [] }),
        forecastModel.listClientProducts(readIds, { includeArchived: true }),
        forecastModel.listProductForecasts(period?.id, readIds),
        forecastModel.listProductWhatIfs(weekStart, readIds),
        access.canViewTeam ? forecastModel.listPlantTargets(period?.id) : Promise.resolve([]),
        self ? safe(odooService.getInvoicesForRange({ from: addDays(today, -89), to: today })) : null
      ]);
      const pool = links?.pool || new Map();
      const orders = invoices?.orders || [];
      const within = (range) => orders.filter((row) => row.invoiceDate >= range.from && row.invoiceDate <= range.to);
      const common = {
        links: links?.map || new Map(), pool, forecasts, whatIfMonth, whatIfWeek,
        invoicesMonth: within(calendar), invoicesWeek: within(week), invoicesWhatIf: within(span), monthWeeks
      };
      const now = new Date();
      const forSeller = (rows, sellerId) => rows.filter((row) => Number(row.seller_user_id) === Number(sellerId));
      const canSeeQuantities = user.role === 'admin' && access.canViewTeam;
      const weeklyProducts = canSeeQuantities ? await forecastModel.listProductWhatIfs(rangeWeeks[0], readIds, rangeWeeks.at(-1)) : [];
      const quantities = (sellers) => canSeeQuantities ? forecastQuantityReport({
        sellers, products: clientProducts, forecasts: productForecasts, commitments: weeklyProducts, invoices: []
      }) : undefined;
      const importProductsFor = async (block) => {
        const clients = new Set(block.clients.map((client) => Number(client.partnerId)));
        const assigned = new Set(links && !links.stale ? block.clients.filter((client) => client.assigned).map((client) => Number(client.partnerId)) : []);
        const unassigned = new Set((block.unassignedAvailable || []).map((client) => Number(client.partnerId)));
        const known = new Set(clientProducts.filter((product) => Number(product.seller_user_id) === Number(block.sellerUserId))
          .map((product) => `${product.odoo_partner_id}:${product.odoo_product_id}`));
        const detected = new Map();
        for (const invoice of [...orders, ...(comparisonInvoices?.orders || []), ...(productHistory?.orders || [])]) {
          const ownInvoice = Number(invoice.salesperson?.id) === Number(block.odooUserId);
          const partnerId = [invoice.commercialPartner?.id, invoice.customer?.id].map(Number)
            .find((id) => assigned.has(id) || (ownInvoice && (clients.has(id) || unassigned.has(id))));
          if (!partnerId) continue;
          for (const line of invoice.productQuantities || []) {
            const id = integer(line.product?.id);
            const uomId = integer(line.uom?.id);
            const key = `${partnerId}:${id}`;
            if (!id || !line.product?.name || !uomId || !line.uom?.name || known.has(key)) continue;
            if (detected.get(key)?.date >= invoice.invoiceDate) continue;
            const unit = UOMS.find((uom) => productNameKey(uom.name) === productNameKey(line.uom.name));
            detected.set(key, {
              date: invoice.invoiceDate, partner_id: partnerId, product_id: id, name: line.product.name.slice(0, 300),
              uom_code: unit?.code || `odoo-${uomId}`, uom_name: line.uom.name.slice(0, 80)
            });
          }
        }
        if (!detected.size) return;
        const sellerId = Number(block.sellerUserId);
        await forecastModel.importInvoiceProducts(sellerId, [...detected.values()]);
        const refreshed = await forecastModel.listClientProducts([sellerId], { includeArchived: true });
        for (let index = clientProducts.length - 1; index >= 0; index -= 1) {
          if (Number(clientProducts[index].seller_user_id) === sellerId) clientProducts.splice(index, 1);
        }
        clientProducts.push(...refreshed);
      };

      let mine = null;
      if (self) {
        const ownBlock = buildSellerBlock({ ...common, seller: self, includeClients: true });
        if (ownBlock.clients) await importProductsFor(ownBlock);
        const block = decorateHistory({
          block: attachProducts(ownBlock, clientProducts, productForecasts, productWhatIfs), seller: self,
          historyForecasts, rangeWhatIf, rangeInvoices: comparisonInvoices?.orders || [], rangeWeeks, previousMonths, captureWeekStart: weekStart
        });
        mine = {
          ...block,
          quantities: quantities([self]),
          plantSummary: canSeeQuantities ? plantSummary(clientProducts, productForecasts, plantTargets, weeklyProducts, [self.id]) : undefined,
          forecastStatus: forecastEditState({ period, unlocks: forSeller(forecastUnlocks, self.id), now, ended }),
          weekStatus: whatIfEditState({ weekStart, today, unlocks: forSeller(whatIfUnlocks, self.id), now }),
          // Solo si algo está cerrado: a quién pedirle la reapertura (nombres, sin correos ni permisos).
          managers: null
        };
        if (!mine.forecastStatus.editable || !mine.weekStatus.editable) {
          mine.managers = forecastManagerNames(await forecastModel.listAdminAccounts()).slice(0, 5);
        }
      }

      let teamView = null;
      if (access.canViewTeam) {
        const single = scope.filtered;
        const blocks = team.map((seller) => ({
          ...decorateHistory({
            block: attachProducts(buildSellerBlock({ ...common, seller, includeClients: true }), clientProducts, productForecasts, productWhatIfs), seller,
            historyForecasts, rangeWhatIf, rangeInvoices: comparisonInvoices?.orders || [], rangeWeeks, previousMonths, captureWeekStart: weekStart
          }),
          activeUnlocks: {
            forecast: formatUnlock(pickActiveUnlock(forSeller(forecastUnlocks, seller.id), now)),
            weeks: forSeller(whatIfUnlocks, seller.id).map(formatUnlock)
          }
        }));
        // Clientes sin asignación (abiertos a todos), con quién capturó cada uno y posibles duplicados.
        const captures = await forecastModel.listPeriodCaptures(period?.id);
        const teamTotals = buildTeamTotals(blocks);
        teamView = {
          totals: teamTotals, businessUnits: teamTotals.businessUnits, clients: teamTotals.clients,
          quantities: quantities(team),
          plantSummary: canSeeQuantities ? plantSummary(clientProducts, productForecasts, plantTargets, weeklyProducts, team.map((row) => row.id)) : undefined,
          sellers: blocks, filteredSellerId: single ? Number(team[0]?.id) || null : null,
          unassignedClients: capList(listUnassignedClients(pool, captures), 300)
        };
      }

      const headline = teamView?.totals || mine?.totals || { forecast: 0, realMonth: 0, whatIfWeek: 0, gapForecast: 0 };
      res.json({
        period: { year, month, id: period?.id || null, is_locked: Boolean(period?.is_locked), ended, locked_at: period?.locked_at || null },
        today,
        currentWeek,
        week: { start: week.from, end: week.to, isCurrent: weekStart === currentWeek },
        monthWeeks,
        spans: { calendar, whatIf: span },
        comparisonRange: { from: rangeFrom, to: rangeTo, weeks: rangeWeeks },
        viewer: { userId: Number(user.id), isSeller: access.isSeller, canViewTeam: access.canViewTeam, canManage: access.canManage },
        sellers: (access.canViewTeam ? allSellers : (self ? [self] : [])).map((s) => ({ id: Number(s.id), name: fullName(s), role: s.role })),
        mine,
        team: teamView,
        unlocks: access.canManage ? [...forecastUnlocks, ...whatIfUnlocks].map(formatUnlock) : [],
        odoo: {
          linksAvailable: Boolean(links), linksStale: Boolean(links?.stale), linksFetchedAt: links?.fetchedAt || null,
          realAvailable: Boolean(invoices), comparisonAvailable: Boolean(comparisonInvoices),
          productHistoryAvailable: !self || Boolean(productHistory),
          productHistoryTruncated: Boolean(productHistory?.truncated),
          realTruncated: Boolean(invoices?.truncated || comparisonInvoices?.truncated),
          realFetchedAt: [invoices?.fetchedAt, comparisonInvoices?.fetchedAt].filter(Boolean).sort()[0] || null,
          realStale: [invoices?.fetchedAt, comparisonInvoices?.fetchedAt].some((value) => value && Date.now() - Date.parse(value) > 5 * 60_000)
        },
        // Compatibilidad con la versión anterior del tablero.
        metrics: { forecast: headline.forecast, actual: headline.realMonth, whatIf: headline.whatIfWeek, variance: headline.gapForecast }
      });
    } catch (error) { next(error); }
  },

  async saveForecast(req, res, next) {
    try {
      const prepared = prepareOwnEntries(req);
      if (prepared.error) return res.status(prepared.status).json({ error: prepared.error });
      const year = integer(req.body.year), month = integer(req.body.month);
      const today = mexicoDate();
      const periodError = periodWindowError(year, month, today, 'write');
      if (periodError) return res.status(400).json({ error: periodError });
      const user = req.authUser;
      // Primero se busca sin crear: un intento rechazado nunca crea el periodo.
      const found = await forecastModel.findPeriod(year, month);
      const unlocks = found ? await forecastModel.listActiveForecastUnlocks(found.id, [Number(user.id)]) : [];
      const state = forecastEditState({ period: found, unlocks, ended: isPastMonth(year, month, today) });
      if (!state.editable) {
        return res.status(409).json({
          error: state.reason === 'ended'
            ? 'Ese mes ya terminó. Pide a un administrador que lo reabra para ti.'
            : 'El forecast de este mes está cerrado. Pide a un administrador que lo reabra para ti.'
        });
      }
      const existing = found ? await forecastModel.listForecasts(found.id, [Number(user.id)]) : [];
      const named = await attachLinkedNames(user, prepared.entries, existing);
      if (named.error) return res.status(named.status).json({ error: named.error });
      const period = found || await forecastModel.getOrCreatePeriod(year, month);
      const rows = await forecastModel.upsertForecasts({ periodId: period.id, sellerUserId: Number(user.id), entries: named.entries, updatedBy: user.id });
      const label = `${year}-${pad(month)}`;
      audit(res, { title: `Forecast ${label} de ${fullName(user)}: ${rows.length} cliente(s)`, entityId: period.id, details: { vendedor: fullName(user), vendedorId: Number(user.id), periodo: label, clientes: rows.length } });
      res.json({ entries: rows, entry: rows[0], title: `Forecast ${label}: ${rows.length} cliente(s)` });
    } catch (error) { next(error); }
  },

  async saveWhatIf(req, res, next) {
    try {
      const prepared = prepareOwnEntries(req);
      if (prepared.error) return res.status(prepared.status).json({ error: prepared.error });
      const weekStart = String(req.body.weekStart || '');
      const today = mexicoDate();
      const weekError = weekWindowError(weekStart, today);
      if (weekError) return res.status(400).json({ error: weekError });
      const user = req.authUser;
      const unlocks = await forecastModel.listActiveWhatIfUnlocks([Number(user.id)], weekStart);
      const state = whatIfEditState({ weekStart, today, unlocks });
      if (!state.editable) {
        return res.status(409).json({
          error: state.state === 'future'
            ? 'Esa semana todavía no empieza. Podrás capturarla a partir del lunes.'
            : 'Esta semana ya terminó. Pide a un administrador que la reabra para ti.'
        });
      }
      const existing = await forecastModel.listWhatIf(weekStart, weekStart, [Number(user.id)]);
      const named = await attachLinkedNames(user, prepared.entries, existing);
      if (named.error) return res.status(named.status).json({ error: named.error });
      const rows = await forecastModel.upsertWhatIfs({ sellerUserId: Number(user.id), weekStart, entries: named.entries, updatedBy: user.id });
      audit(res, { title: `What-if semana ${weekStart} de ${fullName(user)}: ${rows.length} cliente(s)`, details: { vendedor: fullName(user), vendedorId: Number(user.id), semana: weekStart, clientes: rows.length } });
      res.json({ entries: rows, entry: rows[0], title: `What-if semana ${weekStart}: ${rows.length} cliente(s)` });
    } catch (error) { next(error); }
  },

  async createClientProduct(req, res, next) {
    try {
      const user = req.authUser;
      if (!req.forecastAccess.isSeller) return res.status(403).json({ error: 'Tu cuenta no está vinculada con un vendedor de Odoo.' });
      const partnerId = integer(req.body.partnerId);
      const source = req.body.source === 'odoo' ? 'odoo' : req.body.source === 'manual' ? 'manual' : null;
      const odooProductId = source === 'odoo' ? integer(req.body.odooProductId) : null;
      let productName = String(req.body.productName || '').trim();
      const uom = UOMS.find((item) => item.code === req.body.uomCode);
      const plants = await safe(odooService.getForecastPlants());
      const plant = plants?.find((item) => item.code === String(req.body.plantCode));
      if (!partnerId || !source || !productName || productName.length > 300 || !uom || !plant || (source === 'odoo' && !odooProductId)) {
        return res.status(400).json({ error: 'Selecciona un producto, planta y unidad de medida válidos' });
      }
      if (source === 'odoo') {
        const catalog = await safe(odooService.getForecastProducts());
        const selected = catalog?.find((item) => Number(item.id) === odooProductId);
        if (!selected) return res.status(400).json({ error: 'El producto de Odoo ya no está disponible. Actualiza la página.' });
        productName = selected.name;
      }
      if (source === 'manual') {
        const names = await forecastModel.listManualProductNames();
        const match = names.find((name) => productNameKey(name) === productNameKey(productName));
        if (req.body.reuseManual === true) {
          if (!match) return res.status(400).json({ error: 'Selecciona un producto manual del catálogo.' });
          productName = match;
        } else {
          const catalog = await safe(odooService.getForecastProducts());
          if (match || catalog?.some((item) => productNameKey(item.name) === productNameKey(productName))) {
            return res.status(409).json({ error: 'Ya existe un producto con ese nombre. Selecciónalo del catálogo.' });
          }
        }
      }
      const existing = await forecastModel.listClientProducts([Number(user.id)]);
      if (source === 'manual' && existing.some((row) => row.source === 'manual' && Number(row.odoo_partner_id) === partnerId && productNameKey(row.product_name) === productNameKey(productName))) {
        return res.status(409).json({ error: 'Ese producto ya está agregado al cliente.' });
      }
      const allowed = await attachLinkedNames(user, [{ partnerId, amount: 0 }], existing.map((row) => ({ odoo_partner_id: row.odoo_partner_id, customer_name: '' })));
      if (allowed.error) return res.status(allowed.status).json({ error: allowed.error });
      const row = await forecastModel.createClientProduct({
        sellerUserId: Number(user.id), partnerId, source, odooProductId, productName,
        uomCode: uom.code, uomName: uom.name, plantCode: plant.code, plantName: plant.name, createdBy: user.id,
        reuseManual: req.body.reuseManual === true, productNameKey
      });
      audit(res, { title: `Producto agregado al forecast de ${fullName(user)}`, entityId: row.id, details: { vendedorId: Number(user.id), clienteId: partnerId, origen: source } });
      res.status(201).json({ product: row, title: `${productName} agregado` });
    } catch (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'Ese producto ya está agregado al cliente' });
      next(error);
    }
  },

  async setClientProductPlant(req, res, next) {
    try {
      const plants = await safe(odooService.getForecastPlants());
      const plant = plants?.find((item) => item.code === String(req.body.plantCode));
      if (!plant) return res.status(400).json({ error: 'Selecciona una planta válida de Odoo' });
      const row = await forecastModel.setClientProductPlant({ id: integer(req.params.id), sellerUserId: Number(req.authUser.id), plantCode: plant.code, plantName: plant.name });
      if (!row) return res.status(404).json({ error: 'Producto no encontrado' });
      res.json({ product: row, title: 'Planta actualizada' });
    } catch (error) { next(error); }
  },

  async savePlantTarget(req, res, next) {
    try {
      const year = integer(req.body.year), month = integer(req.body.month), quantity = productNumber(req.body.quantity, 6);
      const invalidPeriod = periodWindowError(year, month, mexicoDate());
      if (invalidPeriod) return res.status(400).json({ error: invalidPeriod });
      const action = { PUT: 'agregar', PATCH: 'modificar', DELETE: 'eliminar' }[req.method];
      const previous = productNumber(req.body.previous, 6);
      const { plantCode, productKey, uomCode } = req.body;
      const actor = req.authUser;
      const record = async (client, target) => {
        const before = action === 'agregar' ? null : previous;
        const after = action === 'eliminar' ? null : Number(target.quantity);
        const info = {
          periodo: year + '-' + String(month).padStart(2, '0'), planta: target.plant_name,
          producto: target.product_name || 'Meta general', unidad: target.uom_name
        };
        await auditLogModel.create({
          userId: actor.id, userName: fullName(actor) || actor.username || req.user?.username,
          userEmail: actor.email || req.user?.email, username: actor.username || req.user?.username,
          module: 'forecast', action, entityType: 'plant_target', entityId: target.id,
          title: `Meta ${info.periodo} · ${info.planta} · ${info.producto} · ${before ?? '—'} → ${after ?? '—'} ${info.unidad}`.slice(0, 500),
          method: req.method, path: req.originalUrl.split('?')[0], statusCode: 200,
          requestData: { ...info, metaAnterior: before }, responseData: { ...info, metaNueva: after },
          ipAddress: req.ip, userAgent: req.get('user-agent')
        }, client);
      };
      if (action !== 'agregar') {
        if (previous === null || typeof plantCode !== 'string' || typeof uomCode !== 'string'
          || (productKey !== null && (typeof productKey !== 'string' || !productKey))
          || (action === 'modificar' && (quantity === null || quantity === previous))) {
          return res.status(400).json({ error: 'Revisa la meta y proporciona una cantidad distinta para editar.' });
        }
        const period = await forecastModel.findPeriod(year, month);
        if (!period) return res.status(404).json({ error: 'No existe el periodo.' });
        const row = await forecastModel.changePlantTarget({
          periodId: period.id, plantCode, productKey, uomCode, quantity, previous, action, updatedBy: actor.id
        }, record);
        res.locals.auditPersisted = true;
        return res.json({ target: row, title: action === 'eliminar' ? 'Meta eliminada' : 'Meta modificada' });
      }
      const uom = UOMS.find((item) => item.code === req.body.uomCode);
      const plants = await safe(odooService.getForecastPlants());
      const plant = plants?.find((item) => item.code === String(req.body.plantCode));
      if (!year || !month || quantity === null || !uom || !plant) return res.status(400).json({ error: 'Planta, UDM, periodo y meta válidos son requeridos' });
      const requested = typeof req.body.productKey === 'string' ? req.body.productKey : '';
      let productName;
      if (requested.startsWith('odoo:')) {
        const products = await odooService.getForecastProducts();
        productName = products.find((item) => `odoo:${item.id}` === requested)?.name;
      } else if (requested.startsWith('manual:')) {
        const names = await forecastModel.listManualProductNames();
        productName = names.find((name) => `manual:${productNameKey(name)}` === requested);
      }
      if (!productName) return res.status(400).json({ error: 'Selecciona un producto del catálogo.' });
      const period = await forecastModel.getOrCreatePeriod(year, month);
      const row = await forecastModel.changePlantTarget({
        periodId: period.id, plantCode: plant.code, plantName: plant.name, productKey: requested,
        productName: productName.slice(0, 300), uomCode: uom.code, uomName: uom.name, quantity, updatedBy: actor.id, action
      }, record);
      res.locals.auditPersisted = true;
      res.json({ target: row, title: 'Meta creada' });
    } catch (error) {
      if (error.code === '42P01') return res.status(503).json({ error: 'Falta aplicar la migración de metas por producto.' });
      next(error);
    }
  },

  async saveProductForecast(req, res, next) {
    try {
      const normalized = normalizeProductEntries(req.body);
      if (normalized.error) return res.status(400).json({ error: normalized.error });
      const year = integer(req.body.year), month = integer(req.body.month), today = mexicoDate();
      const periodError = periodWindowError(year, month, today, 'write');
      if (periodError) return res.status(400).json({ error: periodError });
      const user = req.authUser;
      const found = await forecastModel.findPeriod(year, month);
      const unlocks = found ? await forecastModel.listActiveForecastUnlocks(found.id, [Number(user.id)]) : [];
      const state = forecastEditState({ period: found, unlocks, ended: isPastMonth(year, month, today) });
      if (!state.editable) return res.status(409).json({ error: 'El forecast de este mes está cerrado.' });
      const period = found || await forecastModel.getOrCreatePeriod(year, month);
      const named = await namesForProductCapture(user, normalized.entries, { periodId: period.id });
      if (named.error) return res.status(named.status).json({ error: named.error });
      const rows = await forecastModel.saveProducts({ periodId: period.id, sellerUserId: Number(user.id), entries: normalized.entries, updatedBy: user.id, names: named.names });
      res.json({ entries: rows, title: `${rows.length} producto(s) guardados` });
    } catch (error) { next(error); }
  },

  async saveProductWhatIf(req, res, next) {
    try {
      const normalized = normalizeProductEntries(req.body);
      if (normalized.error) return res.status(400).json({ error: normalized.error });
      const weekStart = String(req.body.weekStart || ''), today = mexicoDate();
      const weekError = weekWindowError(weekStart, today);
      if (weekError) return res.status(400).json({ error: weekError });
      const user = req.authUser;
      const unlocks = await forecastModel.listActiveWhatIfUnlocks([Number(user.id)], weekStart);
      const state = whatIfEditState({ weekStart, today, unlocks });
      if (!state.editable) return res.status(409).json({ error: 'Esta semana no está abierta para captura.' });
      const named = await namesForProductCapture(user, normalized.entries, { weekStart });
      if (named.error) return res.status(named.status).json({ error: named.error });
      const rows = await forecastModel.saveProducts({ sellerUserId: Number(user.id), weekStart, entries: normalized.entries, updatedBy: user.id, names: named.names });
      res.json({ entries: rows, title: `${rows.length} producto(s) guardados` });
    } catch (error) { next(error); }
  },

  // Requiere forecast.manage (ruta).
  async setLock(req, res, next) {
    try {
      const year = integer(req.body.year), month = integer(req.body.month);
      if (typeof req.body.locked !== 'boolean') return res.status(400).json({ error: 'Periodo y estado requeridos' });
      const periodError = periodWindowError(year, month, mexicoDate(), 'write');
      if (periodError) return res.status(400).json({ error: periodError });
      const period = await forecastModel.setPeriodLock(year, month, req.body.locked, req.user.id);
      // Cerrar el mes lo cierra para todos: también terminan las reaperturas individuales.
      const revoked = req.body.locked ? await forecastModel.revokeForecastUnlocksForPeriod(period.id, req.user.id) : 0;
      const title = `Forecast ${year}-${pad(month)} ${req.body.locked ? 'cerrado' : 'abierto'} para todos`;
      audit(res, { title, entityId: period.id, details: { periodo: `${year}-${pad(month)}`, cerrado: req.body.locked, reaperturasCerradas: revoked } });
      res.json({ period, revokedUnlocks: revoked, title });
    } catch (error) { next(error); }
  },

  // Requiere forecast.manage (ruta).
  async listUnlocks(req, res, next) {
    try {
      const today = mexicoDate();
      const { year, month } = readPeriod(req.query, today);
      const periodError = periodWindowError(year, month, today, 'read');
      if (periodError) return res.status(400).json({ error: periodError });
      const period = await forecastModel.findPeriod(year, month);
      const [forecastUnlocks, whatIfUnlocks] = await Promise.all([
        forecastModel.listActiveForecastUnlocks(period?.id, null),
        forecastModel.listActiveWhatIfUnlocks(null, minWeekFor(today))
      ]);
      res.json({ unlocks: [...forecastUnlocks, ...whatIfUnlocks].map(formatUnlock) });
    } catch (error) { next(error); }
  },

  // Requiere forecast.manage (ruta). Reabre el forecast de un mes (cerrado o ya terminado) o el what-if de una semana pasada para UN vendedor.
  async grantUnlock(req, res, next) {
    try {
      const type = req.body.type;
      if (!['forecast', 'what-if'].includes(type)) return res.status(400).json({ error: 'Tipo de reapertura inválido' });
      const sellerUserId = integer(req.body.sellerUserId);
      let expiresAt;
      try { expiresAt = unlockExpiresAt(req.body.duration); } catch {
        return res.status(400).json({ error: 'Elige una duración válida: 2 horas, 24 horas, 3 días o hasta que la cierres' });
      }
      const today = mexicoDate();
      const name = (seller) => fullName(seller);
      if (type === 'forecast') {
        const year = integer(req.body.year), month = integer(req.body.month);
        const periodError = periodWindowError(year, month, today, 'write');
        if (periodError) return res.status(400).json({ error: periodError });
        const sellers = await forecastModel.listSellers();
        const seller = sellers.find((row) => Number(row.id) === sellerUserId);
        if (!seller) return res.status(404).json({ error: 'No encontramos a ese vendedor' });
        const found = await forecastModel.findPeriod(year, month);
        if (!found?.is_locked && !isPastMonth(year, month, today)) {
          return res.status(409).json({ error: 'El forecast de este mes está abierto para todos; no hace falta reabrirlo.' });
        }
        const period = found || await forecastModel.getOrCreatePeriod(year, month);
        const unlock = await forecastModel.grantForecastUnlock({ periodId: period.id, sellerUserId, grantedBy: req.user.id, expiresAt });
        const label = `${year}-${pad(month)}`;
        const title = `Forecast ${label} reabierto para ${name(seller)}`;
        audit(res, { title, entityId: unlock.id, details: { vendedor: name(seller), vendedorId: sellerUserId, periodo: label, vence: expiresAt ? expiresAt.toISOString() : 'hasta cerrarla' } });
        return res.status(201).json({ unlock: formatUnlock({ ...unlock, ...seller, id: unlock.id }), title });
      }
      const weekStart = String(req.body.weekStart || '');
      const weekError = weekWindowError(weekStart, today);
      if (weekError) return res.status(400).json({ error: weekError });
      if (weekStart >= mondayOf(today)) return res.status(409).json({ error: 'Solo se pueden reabrir semanas que ya terminaron; la semana en curso ya está abierta.' });
      const sellers = await forecastModel.listSellers();
      const seller = sellers.find((row) => Number(row.id) === sellerUserId);
      if (!seller) return res.status(404).json({ error: 'No encontramos a ese vendedor' });
      const unlock = await forecastModel.grantWhatIfUnlock({ sellerUserId, weekStart, grantedBy: req.user.id, expiresAt });
      const title = `What-if semana ${weekStart} reabierto para ${name(seller)}`;
      audit(res, { title, entityId: unlock.id, details: { vendedor: name(seller), vendedorId: sellerUserId, semana: weekStart, vence: expiresAt ? expiresAt.toISOString() : 'hasta cerrarla' } });
      return res.status(201).json({ unlock: formatUnlock({ ...unlock, ...seller, id: unlock.id }), title });
    } catch (error) { next(error); }
  },

  // Requiere forecast.manage (ruta). Cierra ya todas las reaperturas activas de esa llave.
  async revokeUnlock(req, res, next) {
    try {
      const type = req.params.type;
      const id = /^\d{1,12}$/.test(String(req.params.id)) ? Number(req.params.id) : 0;
      if (!['forecast', 'what-if'].includes(type) || !id) return res.status(400).json({ error: 'Reapertura inválida' });
      const target = await forecastModel.findUnlock(type, id);
      const row = target ? await forecastModel.revokeUnlock(type, id, req.user.id) : null;
      if (!row) return res.status(404).json({ error: 'Esa reapertura ya estaba cerrada o ya venció' });
      const scopeLabel = type === 'forecast' ? `forecast (periodo ${target.period_id})` : `what-if semana ${target.week_start}`;
      const title = `Reapertura de ${scopeLabel} cerrada para ${fullName(target)}`;
      audit(res, { title, entityId: id, details: { vendedor: fullName(target), vendedorId: Number(target.seller_user_id), tipo: type, semana: target.week_start, periodoId: target.period_id, cerradas: row.revokedCount } });
      res.json({ unlock: formatUnlock({ ...row, type, first_name: target.first_name, last_name: target.last_name }), title });
    } catch (error) { next(error); }
  }
};
