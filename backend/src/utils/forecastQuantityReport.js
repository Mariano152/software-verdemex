const unitKey = (name) => String(name || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
const aliases = {
  t: ['t', 'ton', 'tonelada', 'toneladas'], kg: ['kg', 'kilogramo', 'kilogramos'],
  g: ['g', 'gramo', 'gramos'], l: ['l', 'litro', 'litros'], ml: ['ml', 'mililitro', 'mililitros'],
  m3: ['m3', 'm³', 'metro cubico', 'metros cubicos'], pza: ['pza', 'pieza', 'piezas', 'unidad', 'unidades'],
  caja: ['caja', 'cajas'], saco: ['saco', 'sacos'], tarima: ['tarima', 'tarimas'],
  rollo: ['rollo', 'rollos'], m: ['m', 'metro', 'metros']
};
const codes = new Map(Object.entries(aliases).flatMap(([code, names]) => names.map((name) => [name, code])));

export function forecastQuantityReport({ sellers, products, forecasts, commitments, invoices }) {
  const ownerIds = new Set(sellers.map((seller) => Number(seller.id)));
  const odooIds = new Set(sellers.map((seller) => Number(seller.odoo_user_id)));
  const configs = new Map(products.filter((row) => ownerIds.has(Number(row.seller_user_id))).map((row) => [Number(row.id), row]));
  const rows = new Map();
  const get = (id, name, unit, unitName) => {
    const key = JSON.stringify([id, unit]);
    if (!rows.has(key)) rows.set(key, { key, name, unit, unitName, forecast: null, commitment: null, actual: null, weekly: {} });
    return rows.get(key);
  };
  for (const [field, captures] of [['forecast', forecasts], ['commitment', commitments]]) {
    for (const capture of captures) {
      const product = configs.get(Number(capture.client_product_id));
      if (!product) continue;
      const id = product.odoo_product_id ? Number(product.odoo_product_id) : `manual:${unitKey(product.product_name).replace(/\s+/g, ' ')}`;
      const row = get(id, product.product_name, product.uom_code, product.uom_name);
      row[field] += Number(capture.quantity);
      if (field === 'commitment' && capture.week_start) {
        row.weekly[capture.week_start] = (row.weekly[capture.week_start] || 0) + Number(capture.quantity);
      }
    }
  }
  for (const invoice of invoices) {
    if (!odooIds.has(Number(invoice.salesperson?.id))) continue;
    for (const line of invoice.productQuantities || []) {
      const label = line.uom?.name || 'UDM desconocida';
      const unit = codes.get(unitKey(label)) || `odoo:${line.uom?.id || 'unknown'}`;
      const row = get(line.product.id, line.product.name, unit, label);
      row.actual += Number(line.quantity);
    }
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export const productNameKey = (name) => name.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ');

export const plantSummary = (products, forecastRows, targets, weeklyRows, sellerIds = null) => {
  const allowed = sellerIds ? new Set(sellerIds.map(Number)) : null;
  const productById = new Map(products.map((row) => [Number(row.id), row]));
  const grouped = new Map();
  const ensure = (plantCode, plantName, uomCode, uomName, productKey, productName) => {
    const key = JSON.stringify([plantCode, uomCode, productKey]);
    if (!grouped.has(key)) grouped.set(key, { key, plantCode, plantName, uomCode, uomName, productKey, productName, target: null, forecast: 0, weekly: {}, captured: false });
    return grouped.get(key);
  };
  targets.forEach((row) => {
    const item = ensure(row.plant_code, row.plant_name, row.uom_code, row.uom_name, row.product_key, row.product_name);
    item.target = Number(row.quantity);
  });
  const productRows = new Map();
  const productRow = (product) => {
    if (!product?.plant_code || (allowed && !allowed.has(Number(product.seller_user_id)))) return;
    const id = Number(product.id);
    if (!productRows.has(id)) {
      const key = product.odoo_product_id ? `odoo:${product.odoo_product_id}` : `manual:${productNameKey(product.product_name)}`;
      productRows.set(id, ensure(product.plant_code, product.plant_name, product.uom_code, product.uom_name, key, product.product_name));
    }
    return productRows.get(id);
  };
  products.filter(product => product.active).forEach(productRow);
  weeklyRows.forEach(row => {
    const item = productRow(productById.get(Number(row.client_product_id)));
    if (item) item.weekly[row.week_start] = (item.weekly[row.week_start] ?? 0) + Number(row.quantity);
  });
  forecastRows.forEach((row) => {
    const product = productById.get(Number(row.client_product_id));
    const item = productRow(product);
    if (!item) return;
    item.captured = true;
    item.forecast += Number(row.quantity) || 0;
    const legacy = grouped.get(JSON.stringify([product.plant_code, product.uom_code, null]));
    if (legacy) legacy.forecast += Number(row.quantity) || 0;
  });
  return [...grouped.values()].map((row) => ({ ...row, available: row.target === null ? null : row.target - row.forecast, utilization: row.target > 0 ? (row.forecast / row.target) * 100 : null }))
    .sort((a, b) => a.plantName.localeCompare(b.plantName, 'es') || a.uomName.localeCompare(b.uomName, 'es'));
};
