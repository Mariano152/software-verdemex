import { MAX_INVOICE_MONTHS, canonicalBusinessUnit, inAnyRange, monthsCovering } from '../utils/forecastRules.js';
import { query } from '../config/database.js';

const DEFAULT_URL = 'https://verdemex.somoslink.com.mx/odoo';
const PAGE_SIZE = 1000;
const MAX_RECORDS = 50000;
const PAGE_CONCURRENCY = 5;

const config = () => {
  const url = String(process.env.ODOO_URL || DEFAULT_URL).replace(/\/$/, '');
  let rpcUrl = String(process.env.ODOO_RPC_URL || '').replace(/\/$/, '');
  if (!rpcUrl) {
    const parsed = new URL(url);
    rpcUrl = parsed.pathname === '/odoo' ? parsed.origin : url;
  }
  return {
    url,
    rpcUrl,
    database: process.env.ODOO_DATABASE,
    username: process.env.ODOO_USERNAME,
    apiKey: process.env.ODOO_API_KEY || process.env.ODOO_PASSWORD
  };
};

const RPC_TIMEOUT_MS = 30 * 1000;
export const ODOO_UNAVAILABLE_MESSAGE = 'No pudimos comunicarnos con Odoo. Intenta de nuevo en unos minutos.';
/** Error de Odoo marcado para responder 503 con un mensaje amigable (el detalle solo va al log). */
const unavailable = (detail) => {
  const error = new Error(detail);
  error.code = 'ODOO_UNAVAILABLE';
  error.status = 503;
  error.publicMessage = ODOO_UNAVAILABLE_MESSAGE;
  return error;
};

const rpc = async (service, method, args) => {
  const { rpcUrl } = config();
  let response;
  try {
    response = await fetch(`${rpcUrl}/jsonrpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { service, method, args }, id: Date.now() }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS)
    });
  } catch (error) {
    throw unavailable(error?.name === 'TimeoutError' ? `Odoo no respondió en ${RPC_TIMEOUT_MS / 1000} s` : `Odoo no disponible: ${error?.message}`);
  }
  if (!response.ok) throw unavailable(`Odoo respondió HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error?.data?.message || payload.error.message || 'Error de Odoo');
  return payload.result;
};

let authCache = null;
const invoiceCache = new Map();
const invoiceRequests = new Map();
const invoiceRefreshQueue = [];
let activeInvoiceRefreshes = 0;
const runInvoiceRefresh = async (refresh) => {
  if (activeInvoiceRefreshes >= 2) {
    await new Promise((resolve) => invoiceRefreshQueue.push(resolve));
  } else {
    activeInvoiceRefreshes += 1;
  }
  try {
    return await refresh();
  } finally {
    const next = invoiceRefreshQueue.shift();
    if (next) next();
    else activeInvoiceRefreshes -= 1;
  }
};
const INVOICE_CACHE_MS = 2 * 60 * 1000;
const INVOICE_CACHE_SIZE = 32; // LRU: p. ej. un mes por llave (Forecast) + rangos de Ventas
const LINKS_CACHE_MS = 30 * 60 * 1000;
const STALE_RETRY_MS = 5 * 60 * 1000; // tras una caída, no reintentar la consulta pesada en cada petición
const FAILURE_TTL_MS = 45 * 1000; // sin copia previa: recuerda la caída y responde 503 al instante en vez de esperar 30 s otra vez
let linksFailure = null;
const invoiceFailures = new Map();
/** Error de una caída reciente: siempre se devuelve como 503 amigable. */
const recentFailure = (entry) => (entry && entry.until > Date.now() ? unavailable(`Odoo falló hace poco: ${entry.message}`) : null);
const rememberFailure = (error) => ({ until: Date.now() + FAILURE_TTL_MS, message: error?.message || 'error' });
let linksCache = null;
let linksRequest = null;
let sellersCache = null;
const cacheGet = (key) => {
  const entry = invoiceCache.get(key);
  if (!entry) return null;
  invoiceCache.delete(key); // LRU: se mueve al final
  invoiceCache.set(key, entry);
  return entry;
};
const cacheSet = (key, value) => {
  invoiceCache.delete(key);
  while (invoiceCache.size >= INVOICE_CACHE_SIZE) invoiceCache.delete(invoiceCache.keys().next().value);
  invoiceCache.set(key, { value, expiresAt: Date.parse(value.fetchedAt) + INVOICE_CACHE_MS });
};
const snapshotKey = (from, to, includeLines) => {
  if (!includeLines) return null;
  if (from || to) {
    if (!from || !to) return null;
    if (from.slice(0, 7) !== to.slice(0, 7)) return null;
    const [month] = monthsCovering([{ from, to }]);
    if (month?.from !== from || month?.to !== to) return null;
  }
  const { rpcUrl, database, username } = config();
  return JSON.stringify([rpcUrl, database, username, from || null, to || null]);
};
const authenticate = async () => {
  const settings = config();
  if (!settings.database || !settings.username || !settings.apiKey) {
    const error = new Error('La integración de Odoo no está configurada');
    error.code = 'ODOO_NOT_CONFIGURED';
    throw error;
  }
  if (authCache && authCache.expiresAt > Date.now()) return authCache.uid;
  const uid = await rpc('common', 'authenticate', [settings.database, settings.username, settings.apiKey, {}]);
  if (!uid) throw new Error('Odoo rechazó las credenciales configuradas');
  authCache = { uid, expiresAt: Date.now() + 10 * 60 * 1000 };
  return uid;
};

const execute = async (model, method, positional = [], keyword = {}) => {
  const settings = config();
  const uid = await authenticate();
  return rpc('object', 'execute_kw', [settings.database, uid, settings.apiKey, model, method, positional, keyword]);
};

const searchReadAll = async (model, domain, fields, order = 'id desc') => {
  const count = Math.min(await execute(model, 'search_count', [domain]), MAX_RECORDS);
  const offsets = Array.from({ length: Math.ceil(count / PAGE_SIZE) }, (_, index) => index * PAGE_SIZE);
  const records = [];
  for (let index = 0; index < offsets.length; index += PAGE_CONCURRENCY) {
    const batch = offsets.slice(index, index + PAGE_CONCURRENCY);
    const pages = await Promise.all(batch.map((offset) => execute(model, 'search_read', [domain], {
      fields,
      offset,
      limit: Math.min(PAGE_SIZE, count - offset),
      order
    })));
    pages.forEach((page) => records.push(...page));
  }
  return records;
};

const relation = (value) => Array.isArray(value) ? { id: value[0], name: value[1] } : null;
const number = (value) => Number(value) || 0;

const catalogCustomers = (links) => links.customers.map((row) => ({ id: row.id, name: row.name, salespersonId: row.salespersonId }));

export const odooService = {
  getPublicConfig() {
    const settings = config();
    return {
      configured: Boolean(settings.database && settings.username && settings.apiKey),
      url: settings.url
    };
  },

  /**
   * Catálogo para vincular cuentas: vendedores de Odoo = usuarios activos con clientes asignados O con facturas
   * (así un vendedor nuevo sin facturas también se puede vincular). Reutiliza la caché de vínculos (30 min)
   * y guarda la lista de vendedores con la misma vigencia.
   */
  async getForecastCatalog() {
    const links = await this.getSellerClientLinks();
    if (!sellersCache || sellersCache.key !== links.fetchedAt || sellersCache.expiresAt <= Date.now()) {
      const sellerIds = [...new Set([
        ...links.assigned.map((row) => row.salespersonId),
        ...links.invoiced.map((row) => row.sellerId)
      ].filter(Boolean))];
      let rawSellers;
      try {
        rawSellers = sellerIds.length
          ? await searchReadAll('res.users', [['id', 'in', sellerIds], ['active', '=', true]], ['name', 'login', 'groups_id'], 'name asc, id asc')
          : [];
      } catch (error) {
        if (sellersCache?.value) return { customers: catalogCustomers(links), sellers: sellersCache.value };
        throw error;
      }
      const groupIds = [...new Set(rawSellers.flatMap((row) => row.groups_id || []))];
      let adminGroupIds = new Set();
      if (groupIds.length) {
        try {
          const groups = await searchReadAll('res.groups', [['id', 'in', groupIds]], ['name'], 'id asc');
          adminGroupIds = new Set(groups.filter((group) => /administration|access rights|settings|administraci[oó]n|ajustes/i.test(
            typeof group.name === 'string' ? group.name : JSON.stringify(group.name || '')
          )).map((group) => group.id));
        } catch {
          adminGroupIds = new Set();
        }
      }
      sellersCache = {
        key: links.fetchedAt,
        expiresAt: Date.now() + LINKS_CACHE_MS,
        value: rawSellers.map((row) => ({
          id: row.id,
          name: row.name,
          login: row.login,
          isOdooAdmin: (row.groups_id || []).some((groupId) => adminGroupIds.has(groupId))
        }))
      };
    }
    return { customers: catalogCustomers(links), sellers: sellersCache.value };
  },

  /** Productos vendibles para la captura detallada del Forecast. */
  async getForecastProducts() {
    const rows = await searchReadAll(
      'product.product', [['active', '=', true], ['sale_ok', '=', true]],
      ['name', 'default_code', 'uom_id', 'categ_id'], 'name asc, id asc'
    );
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.default_code || null,
      category: relation(row.categ_id),
      odooUom: relation(row.uom_id)
    }));
  },

  /** Opciones configuradas en el campo Planta de las facturas de Odoo. */
  async getForecastPlants() {
    const fields = await execute('account.move', 'fields_get', [['x_studio_planta']], { attributes: ['selection', 'string'] });
    const selection = fields?.x_studio_planta?.selection || [];
    return selection.map(([code, name]) => ({ code: String(code), name: String(name) }));
  },

  /**
   * Vínculos vendedor-cliente para Forecast (consulta pesada: se guarda en caché 30 min).
   * - assigned: clientes cuyo vendedor asignado (res.partner.user_id) es el vendedor.
   * - invoiced: pares vendedor/cliente comercial con al menos una factura de cliente publicada, de cualquier fecha.
   * Si Odoo falla y hay una copia anterior, se devuelve esa copia marcada como stale.
   */
  async getSellerClientLinks({ forceRefresh = false } = {}) {
    if (!forceRefresh && linksCache && linksCache.expiresAt > Date.now()) return linksCache.value;
    if (linksRequest) return linksRequest;
    if (!forceRefresh && !linksCache?.value) {
      const failure = recentFailure(linksFailure);
      if (failure) throw failure;
    }
    linksRequest = (async () => {
      try {
        const [rawAssigned, rawInvoiced, rawCustomers] = await Promise.all([
          searchReadAll('res.partner', [['user_id', '!=', false]], ['name', 'user_id', 'commercial_partner_id'], 'id asc'),
          execute('account.move', 'read_group', [[
            ['move_type', '=', 'out_invoice'],
            ['state', '=', 'posted'],
            ['invoice_user_id', '!=', false]
          ], ['invoice_user_id', 'commercial_partner_id'], ['invoice_user_id', 'commercial_partner_id']], { lazy: false }),
          searchReadAll('res.partner', [['customer_rank', '>', 0], ['active', '=', true]], ['name', 'user_id', 'commercial_partner_id'], 'id asc')
        ]);
        const value = {
          customers: rawCustomers.map((row) => ({ id: row.id, name: row.name, salespersonId: relation(row.user_id)?.id || null, commercialId: relation(row.commercial_partner_id)?.id || row.id, commercialName: relation(row.commercial_partner_id)?.name || row.name })),
          assigned: rawAssigned.map((row) => {
            const commercial = relation(row.commercial_partner_id);
            return { id: row.id, name: row.name, salespersonId: relation(row.user_id)?.id || null, commercialId: commercial?.id || null, commercialName: commercial?.name || null };
          }),
          invoiced: rawInvoiced.map((row) => ({
            sellerId: relation(row.invoice_user_id)?.id || null,
            partnerId: relation(row.commercial_partner_id)?.id || null,
            partnerName: relation(row.commercial_partner_id)?.name || null
          })).filter((row) => row.sellerId && row.partnerId),
          fetchedAt: new Date().toISOString(),
          stale: false
        };
        linksCache = { value, expiresAt: Date.now() + LINKS_CACHE_MS };
        linksFailure = null;
        return value;
      } catch (error) {
        if (linksCache?.value) {
          // Copia anterior: se sirve unos minutos más sin reintentar en cada petición.
          linksCache = { value: { ...linksCache.value, stale: true }, expiresAt: Date.now() + STALE_RETRY_MS };
          return linksCache.value;
        }
        linksFailure = rememberFailure(error);
        throw error;
      }
    })();
    try {
      return await linksRequest;
    } finally {
      linksRequest = null;
    }
  },

  /**
   * Facturas (sin líneas) de un rango, pidiendo a Odoo meses completos: cada mes es una llave de la caché LRU,
   * así el mes, el periodo del what-if y la semana comparten consultas. truncated = algún mes llegó al límite.
   */
  async getInvoicesForRange({ from, to }) {
    return this.getInvoicesForRanges([{ from, to }]);
  },

  /** Igual que getInvoicesForRange, pero con varios rangos: solo pide los meses que tocan (sin repetir). */
  async getInvoicesForRanges(ranges) {
    const months = monthsCovering(ranges);
    // Tope duro: nunca más de MAX_INVOICE_MONTHS consultas por petición (protege a Odoo y a la caché).
    if (months.length > MAX_INVOICE_MONTHS) {
      throw Object.assign(new Error(`Se pidieron ${months.length} meses de facturas`), {
        status: 400, code: 'TOO_MANY_MONTHS', publicMessage: 'El periodo pedido es demasiado amplio. Elige un mes y una semana cercanos.'
      });
    }
    const results = await Promise.all(months.map((month) => this.getCustomerInvoices({ ...month, includeLines: true })));
    return {
      orders: results.flatMap((result) => result.orders).filter((row) => inAnyRange(row.invoiceDate, ranges)),
      truncated: results.some((result) => result.truncated),
      fetchedAt: results.map((result) => result.fetchedAt).sort()[0] || null,
      months: months.length
    };
  },

  async getSales({ from, to, states = [], includeLines = true }) {
    const domain = [];
    if (from) domain.push(['date_order', '>=', `${from} 00:00:00`]);
    if (to) domain.push(['date_order', '<=', `${to} 23:59:59`]);
    if (states.length) domain.push(['state', 'in', states]);

    const orderFields = [
      'name', 'date_order', 'state', 'partner_id', 'user_id', 'team_id', 'company_id',
      'currency_id', 'amount_untaxed', 'amount_tax', 'amount_total', 'invoice_status',
      'commitment_date', 'create_date', 'write_date', 'order_line'
    ];
    const rawOrders = await searchReadAll('sale.order', domain, orderFields, 'date_order asc, id asc');
    const orders = rawOrders.map((order) => ({
      id: order.id,
      number: order.name,
      date: order.date_order,
      state: order.state,
      customer: relation(order.partner_id),
      salesperson: relation(order.user_id),
      team: relation(order.team_id),
      company: relation(order.company_id),
      currency: relation(order.currency_id),
      untaxed: number(order.amount_untaxed),
      tax: number(order.amount_tax),
      total: number(order.amount_total),
      invoiceStatus: order.invoice_status || null,
      commitmentDate: order.commitment_date || null,
      createdAt: order.create_date,
      updatedAt: order.write_date,
      lineIds: order.order_line || []
    }));

    let lines = [];
    const lineIds = orders.flatMap((order) => order.lineIds);
    if (includeLines && lineIds.length) {
      const rawLines = await searchReadAll('sale.order.line', [['id', 'in', lineIds]], [
        'order_id', 'product_id', 'product_uom_qty', 'qty_delivered', 'qty_invoiced',
        'price_unit', 'discount', 'price_subtotal', 'price_tax', 'price_total'
      ]);
      lines = rawLines.map((line) => ({
        id: line.id,
        orderId: relation(line.order_id)?.id,
        product: relation(line.product_id),
        quantity: number(line.product_uom_qty),
        delivered: number(line.qty_delivered),
        invoiced: number(line.qty_invoiced),
        unitPrice: number(line.price_unit),
        discount: number(line.discount),
        subtotal: number(line.price_subtotal),
        tax: number(line.price_tax),
        total: number(line.price_total)
      }));
    }

    return { orders, lines, truncated: rawOrders.length >= MAX_RECORDS, fetchedAt: new Date().toISOString() };
  },

  async getCustomerInvoices({ from, to, includeLines = true, forceRefresh = false }) {
    const cacheKey = `${from || 'all'}:${to || 'all'}:${includeLines}`;
    const storedKey = snapshotKey(from, to, includeLines);
    let cached = cacheGet(cacheKey);
    if (!cached && storedKey) {
      try {
        const result = await query('SELECT payload FROM odoo_invoice_snapshots WHERE cache_key = $1', [storedKey]);
        cached = cacheGet(cacheKey);
        if (!cached && result.rows[0]) {
          cacheSet(cacheKey, result.rows[0].payload);
          cached = cacheGet(cacheKey);
        }
      } catch (error) {
        console.warn('Odoo invoice snapshot read:', error.code || error.name);
      }
    }
    if (!forceRefresh && cached) {
      if (cached.expiresAt <= Date.now() && !recentFailure(invoiceFailures.get(cacheKey))) {
        void this.refreshCustomerInvoices({ from, to, includeLines, cacheKey, storedKey }).catch(() => {});
      }
      return cached.value;
    }
    return this.refreshCustomerInvoices({ from, to, includeLines, cacheKey, storedKey, forceRefresh });
  },

  async refreshCustomerInvoices({ from, to, includeLines, cacheKey, storedKey, forceRefresh }) {
    if (invoiceRequests.has(cacheKey)) return invoiceRequests.get(cacheKey);
    if (!forceRefresh) {
      const failure = recentFailure(invoiceFailures.get(cacheKey));
      if (failure) throw failure;
    }
    const request = runInvoiceRefresh(async () => {
      const domain = [
      ['move_type', '=', 'out_invoice'],
      ['state', '=', 'posted'],
      ['payment_state', 'in', ['paid', 'not_paid', 'partial']]
    ];
      if (from) domain.push(['invoice_date', '>=', from]);
      if (to) domain.push(['invoice_date', '<=', to]);

      const invoiceFields = [
      'name', 'invoice_date', 'invoice_date_due', 'partner_id', 'invoice_user_id',
      'team_id', 'company_id', 'currency_id', 'amount_untaxed', 'amount_tax',
      'amount_total', 'amount_residual', 'payment_state', 'x_studio_planta',
      'l10n_mx_edi_payment_policy', 'invoice_origin', 'create_date', 'write_date',
      'invoice_line_ids', 'commercial_partner_id'
    ];
      const rawInvoices = await searchReadAll('account.move', domain, invoiceFields, 'invoice_date asc, id asc');
      const orders = rawInvoices.map((invoice) => ({
      id: invoice.id,
      number: invoice.name,
      date: `${invoice.invoice_date} 00:00:00`,
      invoiceDate: invoice.invoice_date,
      dueDate: invoice.invoice_date_due || null,
      state: 'sale',
      paymentState: invoice.payment_state || 'not_paid',
      paymentPolicy: invoice.l10n_mx_edi_payment_policy || null,
      plant: invoice.x_studio_planta || 'Sin planta',
      origin: invoice.invoice_origin || null,
      customer: relation(invoice.partner_id),
      commercialPartner: relation(invoice.commercial_partner_id),
      salesperson: relation(invoice.invoice_user_id),
      team: relation(invoice.team_id),
      company: relation(invoice.company_id),
      currency: relation(invoice.currency_id),
      untaxed: number(invoice.amount_untaxed),
      tax: number(invoice.amount_tax),
      total: number(invoice.amount_total),
      residual: Math.max(0, number(invoice.amount_residual)),
      paidAmount: Math.max(0, number(invoice.amount_total) - number(invoice.amount_residual)),
      createdAt: invoice.create_date,
      updatedAt: invoice.write_date,
      lineIds: invoice.invoice_line_ids || []
    }));

      let lines = [];
      let linesTruncated = false;
      const lineIds = orders.flatMap((invoice) => invoice.lineIds);
      if (includeLines && lineIds.length) {
      const rawLines = await searchReadAll('account.move.line', [['id', 'in', lineIds]], [
        'move_id', 'product_id', 'name', 'quantity', 'price_unit', 'discount',
        'price_subtotal', 'price_total', 'display_type', 'product_category_id', 'product_uom_id'
      ]);
      linesTruncated = rawLines.length >= MAX_RECORDS;
      lines = rawLines.filter((line) => line.display_type === 'product' || line.product_id).map((line) => ({
        id: line.id,
        orderId: relation(line.move_id)?.id,
        product: relation(line.product_id) || { id: `description-${line.id}`, name: line.name || 'Concepto sin producto' },
        productCategory: relation(line.product_category_id),
        uom: relation(line.product_uom_id),
        businessUnit: canonicalBusinessUnit(relation(line.product_category_id)),
        quantity: number(line.quantity),
        delivered: 0,
        invoiced: number(line.quantity),
        unitPrice: number(line.price_unit),
        discount: number(line.discount),
        subtotal: number(line.price_subtotal),
        tax: number(line.price_total) - number(line.price_subtotal),
        total: number(line.price_total)
      }));
      const amountsByInvoice = new Map();
      const productsByInvoice = new Map();
      lines.forEach((line) => {
        if (typeof line.product.id === 'number') {
          if (!productsByInvoice.has(line.orderId)) productsByInvoice.set(line.orderId, []);
          productsByInvoice.get(line.orderId).push({ product: line.product, uom: line.uom, quantity: line.quantity });
        }
        if (!amountsByInvoice.has(line.orderId)) amountsByInvoice.set(line.orderId, {});
        const amounts = amountsByInvoice.get(line.orderId);
        amounts[line.businessUnit] = number(amounts[line.businessUnit]) + number(line.subtotal);
      });
      orders.forEach((invoice) => { invoice.businessAmounts = amountsByInvoice.get(invoice.id) || {}; });
      orders.forEach((invoice) => { invoice.productQuantities = productsByInvoice.get(invoice.id) || []; });
      }

      const result = {
      orders,
      lines,
      source: 'account.move',
      truncated: rawInvoices.length >= MAX_RECORDS || linesTruncated,
      fetchedAt: new Date().toISOString()
      };
      const previous = cacheGet(cacheKey)?.value;
      if (result.truncated && previous && !previous.truncated) {
        throw unavailable('Odoo devolvió una consulta parcial; se conserva la última copia completa.');
      }
      cacheSet(cacheKey, result);
      if (storedKey && !result.truncated) {
        try {
          await query(
            `INSERT INTO odoo_invoice_snapshots (cache_key, fetched_at, payload) VALUES ($1, $2, $3)
             ON CONFLICT (cache_key) DO UPDATE SET fetched_at = EXCLUDED.fetched_at, payload = EXCLUDED.payload
             WHERE odoo_invoice_snapshots.fetched_at < EXCLUDED.fetched_at`,
            [storedKey, result.fetchedAt, result]
          );
        } catch (error) {
          console.warn('Odoo invoice snapshot write:', error.code || error.name);
        }
      }
      return result;
    });
    invoiceRequests.set(cacheKey, request);
    try {
      const result = await request;
      invoiceFailures.delete(cacheKey);
      return result;
    } catch (error) {
      invoiceFailures.set(cacheKey, rememberFailure(error));
      while (invoiceFailures.size > INVOICE_CACHE_SIZE) invoiceFailures.delete(invoiceFailures.keys().next().value);
      throw error;
    } finally {
      invoiceRequests.delete(cacheKey);
    }
  }
};
