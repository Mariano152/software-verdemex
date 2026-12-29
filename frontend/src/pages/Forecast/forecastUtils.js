// Funciones puras del módulo Forecast (formato, filtros, borradores). Probadas con vitest.

const moneyFormat = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const compactFormat = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 });

export const money = (value) => moneyFormat.format(Number(value) || 0);
export const compactMoney = (value) => compactFormat.format(Number(value) || 0);
const quantityExact = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 6 });
const quantityCompact = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 2 });
export const exactQuantity = (value) => value == null ? '—' : quantityExact.format(value);
export const compactQuantity = (value) => Math.abs(value) >= 1000 ? quantityCompact.format(value) : exactQuantity(value);
export const manualProductKey = (name) => `manual:${name.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ')}`;
/** 4) Porcentaje legible; por encima de 999% ya no informa nada y se muestra ">999%". */
export const pctLabel = (value) => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  if (Number(value) > 999) return '>999%';
  return `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(value)}%`;
};

export const monthName = (month) => {
  const name = new Intl.DateTimeFormat('es-MX', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, month - 1, 1)));
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** "7 – 13 dic" a partir del lunes 'YYYY-MM-DD'. */
export const weekLabel = (weekStart) => {
  if (!weekStart) return '';
  const start = new Date(`${weekStart}T12:00:00Z`);
  const end = new Date(start.getTime() + 6 * 86400000);
  const fmt = (date, withMonth) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', ...(withMonth ? { month: 'short' } : {}), timeZone: 'UTC' }).format(date);
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  return `${fmt(start, !sameMonth)} – ${fmt(end, true)}`.replace(/\./g, '');
};

/** Etiqueta ISO corta de semana (p. ej. S48), usada en el reporte ejecutivo. */
export const isoWeekLabel = (iso) => {
  if (!iso) return '—';
  const date = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return '—';
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return `S${Math.ceil((((date - yearStart) / 86400000) + 1) / 7)}`;
};

/** "del 30 nov al 6 dic" a partir del lunes 'YYYY-MM-DD'. */
export const weekRangeText = (weekStart) => {
  if (!weekStart) return '';
  const fmt = (date) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date).replace(/\./g, '');
  const start = new Date(`${weekStart}T12:00:00Z`);
  return `del ${fmt(start)} al ${fmt(new Date(start.getTime() + 6 * 86400000))}`;
};

/** "1 dic 2026" a partir de 'YYYY-MM-DD'. */
export const dayLabel = (iso) => (iso ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${iso}T12:00:00Z`)).replace(/\./g, '').replace(/ de /g, ' ') : '');

/** Fecha y hora en hora de México: "10 dic, 10:06 a. m.". */
export const dateTimeLabel = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Mexico_City'
  }).formatToParts(date).map((part) => [part.type, part.value]));
  const period = /^p/i.test(parts.dayPeriod || '') ? 'p. m.' : 'a. m.';
  return `${parts.day} ${String(parts.month).replace('.', '')}, ${parts.hour}:${parts.minute} ${period}`;
};

const amountFormat = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });
/** Cantidad guardada como texto del input, con separadores es-MX ("1,185,000"). */
export const formatAmountInput = (value) => (value === null || value === undefined || value === '' ? '' : amountFormat.format(Number(value) || 0));

/** Tono del avance: bajo (<50), medio (<90), bien (>=90). null = sin meta. */
export const progressTone = (pct) => {
  if (pct === null || pct === undefined) return 'none';
  if (pct >= 90) return 'good';
  if (pct >= 50) return 'mid';
  return 'low';
};

/** Texto del estado de captura (banner y etiquetas). */
export const statusText = (status, { kind = 'forecast' } = {}) => {
  if (!status) return '';
  if (status.state === 'open') return kind === 'forecast' ? 'Abierto' : 'Semana en curso · cierra el domingo 23:59';
  if (status.state === 'unlocked') return status.until ? `Abierto para ti hasta ${dateTimeLabel(status.until)}` : 'Abierto para ti hasta que un administrador lo cierre';
  if (status.state === 'future') return 'Todavía no empieza';
  if (status.reason === 'ended') return 'Cerrado: el mes terminó';
  return 'Cerrado';
};

const normalize = (text) => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Igual que el backend (buildSellerBlock): un cliente cuenta en el avance si está vinculado o si el vendedor
 * ya capturó algo para él (p. ej. uno sin asignación con solo what-if). Falta = cuenta y no tiene ese dato.
 */
export const countsForProgress = (client) => Boolean(client?.linked || client?.hasForecast || client?.hasWhatIfWeek || Number(client?.whatIfMonth) > 0);
export const isClientMissing = (client, field = 'hasForecast') => countsForProgress(client) && !client[field];

/** Filtra clientes por estado ("missing" | "done" | "all") y búsqueda sin acentos. */
export const filterClients = (clients = [], { filter = 'all', search = '', field = 'hasForecast' } = {}) => {
  const term = normalize(search.trim());
  return clients.filter((client) => {
    if (filter === 'missing' && !isClientMissing(client, field)) return false;
    if (filter === 'done' && !client[field]) return false;
    return !term || normalize(client.name).includes(term);
  });
};

/** Busca en la lista de clientes sin vendedor y limita cuántos se pintan. */
export const searchPool = (pool = [], search = '', limit = 30) => {
  const term = normalize(search.trim());
  const matches = term ? pool.filter((client) => normalize(client.name).includes(term)) : pool;
  return { items: matches.slice(0, limit), total: matches.length, hidden: Math.max(0, matches.length - limit) };
};

/** Convierte lo que escribe el usuario ("12,500.50", "$ 3000") en número. null si está vacío; NaN si es inválido. */
export const parseAmount = (text) => {
  const clean = String(text ?? '').replace(/[$\s]/g, '').replace(/,/g, '');
  if (clean === '') return null;
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return Number.NaN;
  return Number(clean);
};

/**
 * Capturas que cambiaron respecto a lo guardado.
 * @param {Record<string,string>} drafts texto por partnerId
 * @param {Array} clients filas con partnerId y el campo guardado
 * @returns {{entries:Array<{partnerId:number,amount:number}>, invalid:number[]}}
 */
export const dirtyEntries = (drafts = {}, clients = [], field = 'forecast', hasField = 'hasForecast') => {
  const saved = new Map(clients.map((client) => [String(client.partnerId), client]));
  const entries = [];
  const invalid = [];
  Object.entries(drafts).forEach(([partnerId, text]) => {
    const amount = parseAmount(text);
    if (amount === null) return; // vacío: no se guarda (no se borra nada)
    if (Number.isNaN(amount)) { invalid.push(Number(partnerId)); return; }
    const row = saved.get(partnerId);
    if (row && row[hasField] && Number(row[field]) === amount) return;
    entries.push({ partnerId: Number(partnerId), amount });
  });
  return { entries, invalid };
};

/**
 * Al salir de un campo vacío se quita el borrador: borrar un monto guardado NO lo elimina, vuelve a mostrar
 * el valor guardado (dirtyEntries ya ignora los vacíos; así la barra de cambios y el campo dicen lo mismo).
 */
export const settleDraft = (drafts = {}, partnerId) => {
  const text = drafts[partnerId];
  if (text === undefined) return drafts;
  const amount = parseAmount(text);
  if (amount !== null) {
    // G4: una cantidad válida se deja con separadores es-MX al salir del campo.
    if (Number.isNaN(amount)) return drafts;
    const formatted = formatAmountInput(amount);
    return formatted === text ? drafts : { ...drafts, [partnerId]: formatted };
  }
  const next = { ...drafts };
  delete next[partnerId];
  return next;
};

/** Barras comparativas por vendedor: ancho relativo al mayor valor del grupo. */
export const barScale = (rows = [], keys = ['forecast', 'whatIfMonth', 'realMonth']) => {
  const max = Math.max(0, ...rows.flatMap((row) => keys.map((key) => Number(row[key]) || 0)));
  return (value) => (max > 0 ? Math.max(0, Math.min(100, ((Number(value) || 0) / max) * 100)) : 0);
};

/** Cifras brutas del reporte ejecutivo; no mezcla el Real total con el Real comparable. */
export const executiveMetrics = (totals = {}) => {
  const forecast = Number(totals.forecast) || 0;
  const actual = Number(totals.realMonth) || 0;
  const whatIf = Number(totals.latestWhatIf ?? totals.whatIfMonth) || 0;
  return {
    forecast,
    actual,
    whatIf,
    delta: actual - forecast,
    pctActual: forecast > 0 ? (actual / forecast) * 100 : null,
    pctWhatIf: forecast > 0 ? (whatIf / forecast) * 100 : null
  };
};

export const DURATION_OPTIONS = [
  { value: '2h', label: '2 horas' },
  { value: '24h', label: '24 horas' },
  { value: '3d', label: '3 días' },
  { value: 'open', label: 'Hasta que lo cierre' }
];

/** Semanas pasadas (lunes) para reabrir: las últimas n antes de la semana en curso. */
export const WEEK_OPTIONS = 12; // semanas pasadas que ofrece la interfaz (el servidor acepta hasta 26)
export const pastWeeks = (currentWeek, count = WEEK_OPTIONS) => {
  if (!currentWeek) return [];
  const base = new Date(`${currentWeek}T12:00:00Z`).getTime();
  return Array.from({ length: count }, (_, index) => new Date(base - (index + 1) * 7 * 86400000).toISOString().slice(0, 10));
};

export const SORTS = [
  { value: 'real', label: 'Mayor Real primero' },
  { value: 'completeness', label: 'Menos completos primero' },
  { value: 'gap', label: 'Más lejos del forecast comparable' },
  { value: 'name', label: 'Nombre' }
];
/** Ordena vendedores del equipo sin modificar el arreglo original. */
export const sortSellers = (sellers = [], sort = 'real') => [...sellers].sort((a, b) => {
  if (sort === 'name') return a.name.localeCompare(b.name, 'es');
  if (sort === 'gap') return a.totals.gapForecast - b.totals.gapForecast || a.name.localeCompare(b.name, 'es');
  if (sort === 'real') {
    const ar = Number(a.totals.realMonth) || 0, br = Number(b.totals.realMonth) || 0;
    return Number(ar === 0) - Number(br === 0) || br - ar || a.name.localeCompare(b.name, 'es') || Number(a.sellerUserId) - Number(b.sellerUserId);
  }
  const pa = a.completeness.total ? a.completeness.captured / a.completeness.total : 1;
  const pb = b.completeness.total ? b.completeness.captured / b.completeness.total : 1;
  return pa - pb || b.missingCount - a.missingCount || a.name.localeCompare(b.name, 'es');
});

/** Orden ejecutivo: mayor facturación primero; clientes sin venta quedan al final. */
export const sortClientsByReal = (clients = []) => [...clients].sort((a, b) => (
  Number((Number(a.realMonth) || 0) === 0) - Number((Number(b.realMonth) || 0) === 0)
  || (Number(b.realMonth) || 0) - (Number(a.realMonth) || 0)
  || (Number(b.forecast) || 0) - (Number(a.forecast) || 0)
  || a.name.localeCompare(b.name, 'es')
  || Number(a.partnerId) - Number(b.partnerId)
));

/** En captura pone primero a los clientes que ya tienen venta real en el alcance activo. */
export const sortClientsByCurrentReal = (clients = [], mode = 'forecast') => {
  const field = mode === 'whatif' ? 'realWeek' : 'realMonth';
  return [...clients].sort((a, b) => (
    Number((Number(a[field]) || 0) === 0) - Number((Number(b[field]) || 0) === 0)
    || (Number(b[field]) || 0) - (Number(a[field]) || 0)
    || a.name.localeCompare(b.name, 'es')
    || Number(a.partnerId) - Number(b.partnerId)
  ));
};

/** En clientes sin asignación no hay Real atribuible; se usa la suma de forecasts capturados. */
export const unassignedCapturedTotal = (client) => (client?.capturedBy || [])
  .reduce((total, capture) => total + (Number(capture.amount) || 0), 0);
export const sortUnassignedClients = (clients = []) => [...clients].sort((a, b) => (
  unassignedCapturedTotal(b) - unassignedCapturedTotal(a)
  || a.name.localeCompare(b.name, 'es')
  || Number(a.partnerId) - Number(b.partnerId)
));

/** Vendedores con clientes sin forecast, para confirmar el cierre del mes. */
export const missingBySeller = (sellers = []) => sellers.filter((s) => s.missingCount > 0)
  .map((s) => ({ sellerUserId: s.sellerUserId, name: s.name, missing: s.missingCount }))
  .sort((a, b) => b.missing - a.missing);

/** "3 de 4 vendedores sin completar" (o null si todos completaron). */
export const incompleteLine = (sellers = []) => {
  // K2: los vendedores sin clientes vinculados no tienen nada que capturar: no cuentan como pendientes.
  const withClients = sellers.filter((s) => s.completeness.total > 0);
  const pending = withClients.filter((s) => s.missingCount > 0).length;
  return pending ? `${pending} de ${withClients.length} vendedor${withClients.length === 1 ? '' : 'es'} sin completar` : null;
};

/** Semanas que se ofrecen con un mes: la actual y las del periodo what-if del mes dentro de las últimas WEEK_OPTIONS. */
export const weekOptionsFor = (currentWeek, monthWeeks = [], selected = null) => {
  const allowed = new Set([currentWeek, ...pastWeeks(currentWeek, WEEK_OPTIONS)]);
  const list = new Set([currentWeek, ...monthWeeks.filter((w) => allowed.has(w))]);
  if (selected && allowed.has(selected)) list.add(selected);
  return [...list].filter(Boolean).sort().reverse();
};

/** Ventana de consulta del tablero (igual que el backend): de 24 meses atrás al próximo mes. */
export const READ_WINDOW = { before: 24, after: 1 };
export const periodAllowed = (year, month, today) => {
  const offset = (year * 12 + month - 1) - (Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1);
  return offset >= -READ_WINDOW.before && offset <= READ_WINDOW.after;
};

/** G4: "= $150,000 MXN" para lo que se está escribiendo; vacío si no es una cantidad válida. */
export const amountPreview = (text) => {
  const amount = parseAmount(text);
  return amount === null || Number.isNaN(amount) ? '' : `= $${formatAmountInput(amount)} MXN`;
};

/** K5: brecha con signo explícito y menos tipográfico: "+$1,000" / "−$1,791,044". */
export const signedMoney = (value) => `${Number(value) >= 0 ? '+' : '−'}${money(Math.abs(Number(value) || 0))}`;

/** P5: diferencia real − meta en palabras ("Falta para llegar al forecast" / "Superado por"), sin la palabra «brecha». */
export const gapText = (gap, goal = 'forecast') => {
  const value = Number(gap) || 0;
  return value < 0
    ? { label: `Falta para llegar al ${goal}`, short: `Falta para el ${goal}`, amount: money(-value), good: false }
    : { label: 'Superado por', short: 'Superado por', amount: money(value), good: true };
};

/** P6: semana sin compromiso (what-if en cero): se muestra atenuada en vez de barras en $0. */
export const weekWithoutCommitment = (week) => !(Number(week?.whatIf) > 0);

/**
 * 1) Pestañas por cuenta. «Registrar» solo para quien vende (cuenta vinculada con Odoo); «Resumen» para todos.
 * Por omisión: quien vende abre «Registrar»; el admin que no vende, «Resumen».
 */
export const forecastTabs = ({ isSeller, canViewQuantities }) => [
  ...(isSeller ? ['registrar'] : []), 'resumen', ...(canViewQuantities ? ['cantidades'] : [])
];
export const pickTab = (tabs, requested) => (tabs.includes(requested) ? requested : tabs[0]);
/** Qué muestra «Resumen»: el equipo (admin con forecast.view; si también vende, según el interruptor) o solo lo propio. */
export const summaryShowsTeam = ({ canViewTeam, isSeller, scope = 'equipo' }) => Boolean(canViewTeam && (!isSeller || scope === 'equipo'));
/** 2) Los datos recibidos son de otra cuenta (otra pestaña cambió la sesión). */
export const sessionChangedFor = (viewerUserId, authUserId) => authUserId !== undefined && authUserId !== null
  && viewerUserId !== undefined && Number(viewerUserId) !== Number(authUserId);

export function consolidatePlants(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.plantCode, row.uomCode]);
    if (!groups.has(key)) groups.set(key, {
      key, name: row.plantName, unit: row.uomName, products: [], forecast: 0, target: null
    });
    const group = groups.get(key);
    // La fila general ya incluye el forecast de todos los productos.
    if (row.productKey == null) {
      group.general = row.target;
      continue;
    }
    group.products.push(row);
    group.forecast += row.forecast;
    if (row.target != null) group.target = (group.target ?? 0) + row.target;
  }
  return Array.from(groups.values(), group => ({ ...group, target: group.general ?? group.target }));
}

export function plantCategories(products) {
  const groups = new Map();
  for (const product of products) {
    const name = product.category;
    if (!groups.has(name)) groups.set(name, { name, products: [], forecast: 0, target: null, missing: 0 });
    const category = groups.get(name);
    category.products.push(product);
    category.forecast += product.forecast;
    if (product.target == null) category.missing++;
    else category.target = (category.target ?? 0) + product.target;
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
