import pool, { query } from '../config/database.js';

/** Ejecuta fn(client) dentro de BEGIN/COMMIT; ROLLBACK si falla. */
const withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

// Filtro opcional por vendedores: devuelve el fragmento SQL y agrega el parámetro.
const sellerFilter = (column, sellerIds, values) => {
  if (!Array.isArray(sellerIds)) return '';
  values.push(sellerIds.map(Number));
  return `AND ${column} = ANY($${values.length}::int[])`;
};

const activeUnlock = (alias = '') => { const p = alias ? alias + '.' : ''; return `${p}revoked_at IS NULL AND (${p}expires_at IS NULL OR ${p}expires_at > NOW())`; };
const ACTIVE_UNLOCK = activeUnlock();
const saveLegacyTotal = ({ periodId, weekStart, sellerUserId, entries, sql, params }) => withTransaction(async (client) => {
  const detail = periodId != null ? 'forecast_product_entries' : 'what_if_product_commitments';
  const scope = periodId != null ? 'period_id' : 'week_start';
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`forecast-products:${sellerUserId}`]);
  const { rowCount } = await client.query(
    `SELECT 1 FROM ${detail} e JOIN forecast_client_products cp ON cp.id=e.client_product_id
     WHERE e.${scope}=$1 AND cp.seller_user_id=$2 AND cp.odoo_partner_id=ANY($3::int[]) LIMIT 1`,
    [periodId ?? weekStart, sellerUserId, entries.map((entry) => entry.partnerId)]
  );
  if (rowCount) throw Object.assign(new Error('Actualiza los productos para cambiar el total del cliente.'), { status: 409 });
  return client.query(sql, params);
});

const saveProducts = ({ periodId, weekStart, sellerUserId, entries, updatedBy, names }) => withTransaction(async (client) => {
  const monthly = periodId != null;
  const detail = monthly ? 'forecast_product_entries' : 'what_if_product_commitments';
  const totals = monthly ? 'forecast_entries' : 'what_if_commitments';
  const scope = monthly ? 'period_id' : 'week_start';
  const period = monthly ? periodId : weekStart;
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`forecast-products:${sellerUserId}`]);
  const rows = [];
  const affected = new Set();
  for (const entry of entries) {
    const { rows: [product] } = await client.query(
      'SELECT id, odoo_partner_id FROM forecast_client_products WHERE id=$1 AND seller_user_id=$2 AND active FOR UPDATE',
      [entry.clientProductId, sellerUserId]
    );
    const partnerId = Number(product?.odoo_partner_id);
    if (!product || !names.has(partnerId)) throw Object.assign(new Error('Producto no disponible'), { status: 403 });
    if (entry.remove) {
      const removed = await client.query(`DELETE FROM ${detail} WHERE ${scope}=$1 AND client_product_id=$2`, [period, product.id]);
      await client.query('UPDATE forecast_client_products SET active=FALSE, updated_at=NOW() WHERE id=$1', [product.id]);
      rows.push({ client_product_id: product.id, removed: true });
      if (removed.rowCount) affected.add(partnerId);
      continue;
    } else {
      const { rows: [row] } = await client.query(
        `INSERT INTO ${detail} (${scope},client_product_id,quantity,unit_price,amount,updated_by)
         SELECT $1,$2,$3,$4,round($3::numeric * $4::numeric,2),$5
         WHERE EXISTS (SELECT 1 FROM forecast_client_product_plants WHERE client_product_id=$2)
         ON CONFLICT (${scope},client_product_id) DO UPDATE
         SET quantity=EXCLUDED.quantity,unit_price=EXCLUDED.unit_price,amount=EXCLUDED.amount,updated_by=EXCLUDED.updated_by,updated_at=NOW()
         RETURNING *`, [period, product.id, entry.quantity, entry.unitPrice, updatedBy]
      );
      if (!row) throw Object.assign(new Error('Selecciona la planta del producto'), { status: 400 });
      rows.push(row);
    }
    affected.add(partnerId);
  }
  for (const partnerId of affected) {
    await client.query(
      `INSERT INTO ${totals} (${scope},seller_user_id,odoo_partner_id,customer_name,amount,updated_by)
       SELECT $1,$2,$3,$4,COALESCE(SUM(e.amount),0),$5
       FROM ${detail} e JOIN forecast_client_products cp ON cp.id=e.client_product_id
       WHERE e.${scope}=$1 AND cp.seller_user_id=$2 AND cp.odoo_partner_id=$3
       ON CONFLICT (${scope},seller_user_id,odoo_partner_id) DO UPDATE
       SET amount=EXCLUDED.amount,customer_name=EXCLUDED.customer_name,updated_by=EXCLUDED.updated_by,updated_at=NOW()`,
      [period, sellerUserId, partnerId, names.get(partnerId).slice(0, 300), updatedBy]
    );
  }
  return rows;
});

export const forecastModel = {
  async getOrCreatePeriod(year, month) {
    const result = await query(
      `INSERT INTO forecast_periods (year, month) VALUES ($1, $2)
       ON CONFLICT (year, month) DO UPDATE SET year = EXCLUDED.year
       RETURNING *`, [year, month]
    );
    return result.rows[0];
  },

  /** Periodo existente o null (las lecturas no crean filas). */
  async findPeriod(year, month) {
    const result = await query('SELECT * FROM forecast_periods WHERE year=$1 AND month=$2', [year, month]);
    return result.rows[0] || null;
  },

  async setPeriodLock(year, month, locked, userId) {
    const period = await this.getOrCreatePeriod(year, month);
    const result = await query(
      `UPDATE forecast_periods SET is_locked=$1, locked_at=CASE WHEN $1 THEN NOW() ELSE NULL END,
       locked_by=CASE WHEN $1 THEN $2::int ELSE NULL END, updated_at=NOW() WHERE id=$3 RETURNING *`,
      [locked, userId, period.id]
    );
    return result.rows[0];
  },

  async listSellers() {
    const result = await query(
      `SELECT id, first_name, last_name, email, role, odoo_user_id
       FROM users WHERE role IN ('admin','vendedor') AND odoo_user_id IS NOT NULL AND deleted_at IS NULL ORDER BY first_name, last_name`
    );
    return result.rows;
  },

  /** Administradores activos (para saber quién puede reabrir el forecast); el filtro por permiso se hace en JS. */
  async listAdminAccounts() {
    const result = await query(
      `SELECT id, first_name, last_name, email, role, permissions FROM users WHERE role = 'admin' AND deleted_at IS NULL ORDER BY first_name, last_name`
    );
    return result.rows;
  },

  async listForecasts(periodId, sellerIds = null) {
    if (!periodId) return [];
    const values = [periodId];
    const seller = sellerFilter('f.seller_user_id', sellerIds, values);
    const result = await query(
      `SELECT f.*, u.first_name, u.last_name, u.odoo_user_id
       FROM forecast_entries f JOIN users u ON u.id=f.seller_user_id
       WHERE f.period_id=$1 ${seller} ORDER BY u.first_name, f.customer_name`, values
    );
    return result.rows;
  },

  /** Forecasts de varios meses, incluyendo el periodo para construir comparativos históricos. */
  async listForecastsBetween(from, to, sellerIds = null) {
    const values = [from, to];
    const seller = sellerFilter('f.seller_user_id', sellerIds, values);
    const result = await query(
      `SELECT f.*, p.year, p.month, u.odoo_user_id
       FROM forecast_entries f
       JOIN forecast_periods p ON p.id=f.period_id
       JOIN users u ON u.id=f.seller_user_id
       WHERE make_date(p.year, p.month, 1) BETWEEN date_trunc('month', $1::date) AND date_trunc('month', $2::date)
       ${seller}
       ORDER BY p.year, p.month, f.customer_name`, values
    );
    return result.rows;
  },

  /** Forecast del periodo de todos los vendedores (para la lista de clientes sin asignación). */
  async listPeriodCaptures(periodId) {
    if (!periodId) return [];
    const result = await query(
      `SELECT f.seller_user_id, f.odoo_partner_id, f.amount, u.first_name, u.last_name
       FROM forecast_entries f JOIN users u ON u.id=f.seller_user_id WHERE f.period_id=$1`, [periodId]
    );
    return result.rows;
  },

  /** Guarda en lote (una sola sentencia, atómica) las capturas de un vendedor. */
  async upsertForecasts({ periodId, sellerUserId, entries, updatedBy }) {
    const result = await saveLegacyTotal({ periodId, sellerUserId, entries,
      sql: `INSERT INTO forecast_entries (period_id,seller_user_id,odoo_partner_id,customer_name,amount,updated_by)
       SELECT $1, $2, e.partner_id, e.customer_name, e.amount, $6
       FROM unnest($3::int[], $4::varchar[], $5::numeric[]) AS e(partner_id, customer_name, amount)
       ON CONFLICT (period_id,seller_user_id,odoo_partner_id) DO UPDATE
       SET customer_name=EXCLUDED.customer_name, amount=EXCLUDED.amount, updated_by=EXCLUDED.updated_by, updated_at=NOW()
       RETURNING *`,
      params: [periodId, sellerUserId, entries.map((e) => e.partnerId), entries.map((e) => e.customerName.slice(0, 300)), entries.map((e) => e.amount), updatedBy]
    });
    return result.rows;
  },

  async listWhatIf(from, to, sellerIds = null) {
    const values = [from, to];
    const seller = sellerFilter('w.seller_user_id', sellerIds, values);
    const result = await query(
      `SELECT w.*, u.first_name, u.last_name, u.odoo_user_id
       FROM what_if_commitments w JOIN users u ON u.id=w.seller_user_id
       WHERE w.week_start BETWEEN $1 AND $2 ${seller}
       ORDER BY w.week_start DESC, u.first_name, w.customer_name`, values
    );
    return result.rows.map((row) => ({ ...row, week_start: toDateString(row.week_start) }));
  },

  async upsertWhatIfs({ sellerUserId, weekStart, entries, updatedBy }) {
    const result = await saveLegacyTotal({ weekStart, sellerUserId, entries,
      sql: `INSERT INTO what_if_commitments (seller_user_id,odoo_partner_id,customer_name,week_start,amount,updated_by)
       SELECT $1, e.partner_id, e.customer_name, $5::date, e.amount, $6
       FROM unnest($2::int[], $3::varchar[], $4::numeric[]) AS e(partner_id, customer_name, amount)
       ON CONFLICT (seller_user_id,odoo_partner_id,week_start) DO UPDATE
       SET customer_name=EXCLUDED.customer_name, amount=EXCLUDED.amount, updated_by=EXCLUDED.updated_by, updated_at=NOW()
       RETURNING *`,
      params: [sellerUserId, entries.map((e) => e.partnerId), entries.map((e) => e.customerName.slice(0, 300)), entries.map((e) => e.amount), weekStart, updatedBy]
    });
    return result.rows.map((row) => ({ ...row, week_start: toDateString(row.week_start) }));
  },

  async listClientProducts(sellerIds = null, { includeArchived = false } = {}) {
    const values = [];
    const seller = sellerFilter('cp.seller_user_id', sellerIds, values);
    const result = await query(
      `SELECT cp.*, pp.plant_code, pp.plant_name FROM forecast_client_products cp
       LEFT JOIN forecast_client_product_plants pp ON pp.client_product_id=cp.id
       WHERE (${includeArchived ? 'TRUE' : 'cp.active = TRUE'}) ${seller}
       ORDER BY cp.odoo_partner_id, cp.product_name`, values
    );
    return result.rows;
  },

  async importInvoiceProducts(sellerUserId, products) {
    if (!products.length) return [];
    const { rows } = await query(
      `INSERT INTO forecast_client_products
         (seller_user_id, odoo_partner_id, source, odoo_product_id, product_name, uom_code, uom_name)
       SELECT $1, p.partner_id, 'odoo', p.product_id, p.name, p.uom_code, p.uom_name
       FROM jsonb_to_recordset($2::jsonb) AS p(partner_id int, product_id int, name text, uom_code text, uom_name text)
       ON CONFLICT (seller_user_id, odoo_partner_id, odoo_product_id) WHERE odoo_product_id IS NOT NULL DO NOTHING
       RETURNING *`, [sellerUserId, JSON.stringify(products)]
    );
    return rows;
  },

  async createClientProduct({ sellerUserId, partnerId, source, odooProductId, productName, uomCode, uomName, plantCode, plantName, createdBy, reuseManual, productNameKey }) {
    return withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`forecast-products:${sellerUserId}`]);
      const restored = await client.query(
        `UPDATE forecast_client_products SET active=TRUE, updated_at=NOW()
         WHERE seller_user_id=$1 AND odoo_partner_id=$2 AND NOT active
           AND (($4::int IS NOT NULL AND odoo_product_id=$4)
             OR ($4::int IS NULL AND odoo_product_id IS NULL AND uom_code=$3 AND lower(product_name)=lower($5)))
         RETURNING *`, [sellerUserId, partnerId, uomCode, odooProductId, productName]
      );
      if (restored.rows[0]) {
        const row = restored.rows[0];
        await client.query(
          `INSERT INTO forecast_client_product_plants (client_product_id,plant_code,plant_name) VALUES ($1,$2,$3)
           ON CONFLICT (client_product_id) DO UPDATE SET plant_code=EXCLUDED.plant_code,plant_name=EXCLUDED.plant_name,updated_at=NOW()`,
          [row.id, plantCode, plantName.slice(0, 200)]
        );
        return { ...row, plant_code: plantCode, plant_name: plantName };
      }
      if (source === 'manual') {
        const key = productNameKey(productName);
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`forecast-manual:${key}`]);
        const existing = await client.query("SELECT product_name, seller_user_id, odoo_partner_id FROM forecast_client_products WHERE source='manual'");
        const matches = existing.rows.filter((row) => productNameKey(row.product_name) === key);
        if ((!reuseManual && matches.length) || matches.some((row) => row.seller_user_id === sellerUserId && row.odoo_partner_id === partnerId)) {
          throw Object.assign(new Error('El producto ya existe'), { code: '23505' });
        }
      }
      const result = await client.query(
        `INSERT INTO forecast_client_products
         (seller_user_id,odoo_partner_id,source,odoo_product_id,product_name,uom_code,uom_name,created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [sellerUserId, partnerId, source, odooProductId, productName.slice(0, 300), uomCode, uomName.slice(0, 80), createdBy]
      );
      await client.query('INSERT INTO forecast_client_product_plants (client_product_id,plant_code,plant_name) VALUES ($1,$2,$3)', [result.rows[0].id, plantCode, plantName.slice(0, 200)]);
      return { ...result.rows[0], plant_code: plantCode, plant_name: plantName };
    });
  },

  async setClientProductPlant({ id, sellerUserId, plantCode, plantName }) {
    const result = await query(
      `INSERT INTO forecast_client_product_plants (client_product_id,plant_code,plant_name)
       SELECT cp.id,$3,$4 FROM forecast_client_products cp WHERE cp.id=$1 AND cp.seller_user_id=$2 AND cp.active=TRUE
       ON CONFLICT (client_product_id) DO UPDATE SET plant_code=EXCLUDED.plant_code,plant_name=EXCLUDED.plant_name,updated_at=NOW()
       RETURNING *`,
      [id, sellerUserId, plantCode, plantName]
    );
    return result.rows[0] || null;
  },

  async listPlantTargets(periodId) {
    if (!periodId) return [];
    const result = await query(
      `SELECT plant_code, plant_name, uom_code, uom_name, quantity, product_key, product_name
       FROM forecast_plant_product_targets WHERE period_id=$1
       UNION ALL
       SELECT plant_code, plant_name, uom_code, uom_name, quantity, NULL, NULL
       FROM forecast_plant_targets WHERE period_id=$1`, [periodId]
    ).catch((error) => {
      if (error.code !== '42P01') throw error;
      return query('SELECT *, NULL AS product_key, NULL AS product_name FROM forecast_plant_targets WHERE period_id=$1', [periodId]);
    });
    return result.rows;
  },

  changePlantTarget({ periodId, plantCode, plantName, productKey, productName, uomCode, uomName, quantity, updatedBy, action, previous }, record) {
    return withTransaction(async client => {
      let result;
      if (action === 'agregar') {
        result = await client.query(
          `INSERT INTO forecast_plant_product_targets (period_id,plant_code,plant_name,product_key,product_name,uom_code,uom_name,quantity,updated_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING *`,
          [periodId, plantCode, plantName, productKey, productName, uomCode, uomName, quantity, updatedBy]
        );
      } else {
        const table = productKey === null ? 'forecast_plant_targets' : 'forecast_plant_product_targets';
        const params = [periodId, plantCode, uomCode, previous];
        let where = 'period_id=$1 AND plant_code=$2 AND uom_code=$3 AND quantity=$4';
        if (productKey !== null) where += ' AND product_key=$' + params.push(productKey);
        const sql = action === 'eliminar' ? 'DELETE FROM ' + table :
          `UPDATE ${table} SET quantity=$${params.push(quantity)}, updated_by=$${params.push(updatedBy)}, updated_at=NOW()`;
        result = await client.query(sql + ' WHERE ' + where + ' RETURNING *', params);
      }
      const row = result.rows[0];
      if (!row) throw Object.assign(new Error(action === 'agregar'
        ? 'La meta ya existe. Usa Editar para cambiarla.'
        : 'La meta cambió o fue eliminada. Actualiza el tablero e intenta de nuevo.'), { status: 409 });
      await record(client, row);
      return row;
    });
  },

  async listProductForecasts(periodId, sellerIds = null) {
    if (!periodId) return [];
    const values = [periodId];
    const seller = sellerFilter('cp.seller_user_id', sellerIds, values);
    const result = await query(
      `SELECT e.*, cp.seller_user_id, cp.odoo_partner_id, cp.source, cp.odoo_product_id,
              cp.product_name, cp.uom_code, cp.uom_name
       FROM forecast_product_entries e JOIN forecast_client_products cp ON cp.id=e.client_product_id
       WHERE e.period_id=$1 ${seller}`, values
    );
    return result.rows;
  },

  async listProductWhatIfs(weekStart, sellerIds = null, weekEnd = weekStart) {
    const values = [weekStart, weekEnd];
    const seller = sellerFilter('cp.seller_user_id', sellerIds, values);
    const result = await query(
      `SELECT w.*, cp.seller_user_id, cp.odoo_partner_id, cp.source, cp.odoo_product_id,
              cp.product_name, cp.uom_code, cp.uom_name
       FROM what_if_product_commitments w JOIN forecast_client_products cp ON cp.id=w.client_product_id
       WHERE w.week_start BETWEEN $1::date AND $2::date ${seller}`, values
    );
    return result.rows.map((row) => ({ ...row, week_start: toDateString(row.week_start) }));
  },

  async listManualProductNames() {
    const result = await query("SELECT DISTINCT product_name FROM forecast_client_products WHERE source='manual' ORDER BY product_name");
    return result.rows.map((row) => row.product_name);
  },

  saveProducts,

  // ---------- Reaperturas (tablas de la migración 041) ----------

  async listActiveForecastUnlocks(periodId, sellerIds = null) {
    if (!periodId) return [];
    const values = [periodId];
    const seller = sellerFilter('fu.seller_user_id', sellerIds, values);
    const result = await query(
      `SELECT fu.*, 'forecast' AS type, u.first_name, u.last_name, g.first_name AS granted_by_first_name, g.last_name AS granted_by_last_name
       FROM forecast_unlocks fu JOIN users u ON u.id=fu.seller_user_id LEFT JOIN users g ON g.id=fu.granted_by
       WHERE fu.period_id=$1 AND ${activeUnlock('fu')} ${seller}
       ORDER BY fu.granted_at DESC`, values
    );
    return result.rows;
  },

  /** Reaperturas de what-if activas; minWeek limita a la ventana de semanas que se pueden consultar. */
  async listActiveWhatIfUnlocks(sellerIds = null, minWeek = null) {
    const values = [];
    const seller = sellerFilter('wu.seller_user_id', sellerIds, values);
    let week = '';
    if (minWeek) { values.push(minWeek); week = `AND wu.week_start >= $${values.length}::date`; }
    const result = await query(
      `SELECT wu.*, 'what-if' AS type, u.first_name, u.last_name, g.first_name AS granted_by_first_name, g.last_name AS granted_by_last_name
       FROM what_if_unlocks wu JOIN users u ON u.id=wu.seller_user_id LEFT JOIN users g ON g.id=wu.granted_by
       WHERE ${activeUnlock('wu')} ${seller} ${week}
       ORDER BY wu.granted_at DESC`, values
    );
    return result.rows.map((row) => ({ ...row, week_start: toDateString(row.week_start) }));
  },

  /**
   * Reabre el forecast de un periodo para un vendedor. En una transacción con candado por (periodo, vendedor):
   * dos solicitudes simultáneas se ejecutan una tras otra y nunca queda más de una reapertura activa.
   */
  async grantForecastUnlock({ periodId, sellerUserId, grantedBy, expiresAt }) {
    return withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`forecast_unlock:${periodId}:${sellerUserId}`]);
      await client.query(
        `UPDATE forecast_unlocks SET revoked_at=NOW(), revoked_by=$3
         WHERE period_id=$1 AND seller_user_id=$2 AND ${ACTIVE_UNLOCK}`,
        [periodId, sellerUserId, grantedBy]
      );
      const result = await client.query(
        `INSERT INTO forecast_unlocks (period_id, seller_user_id, granted_by, expires_at)
         VALUES ($1, $2, $3, $4) RETURNING *, 'forecast' AS type`,
        [periodId, sellerUserId, grantedBy, expiresAt]
      );
      return result.rows[0];
    });
  },

  async grantWhatIfUnlock({ sellerUserId, weekStart, grantedBy, expiresAt }) {
    const row = await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`what_if_unlock:${weekStart}:${sellerUserId}`]);
      await client.query(
        `UPDATE what_if_unlocks SET revoked_at=NOW(), revoked_by=$3
         WHERE seller_user_id=$1 AND week_start=$2::date AND ${ACTIVE_UNLOCK}`,
        [sellerUserId, weekStart, grantedBy]
      );
      const result = await client.query(
        `INSERT INTO what_if_unlocks (seller_user_id, week_start, granted_by, expires_at)
         VALUES ($1, $2::date, $3, $4) RETURNING *, 'what-if' AS type`,
        [sellerUserId, weekStart, grantedBy, expiresAt]
      );
      return result.rows[0];
    });
    return row ? { ...row, week_start: toDateString(row.week_start) } : row;
  },

  /**
   * "Cerrar ahora": revoca TODAS las reaperturas activas de la misma llave que la indicada
   * ((periodo, vendedor) o (semana, vendedor)). Devuelve la primera fila revocada o null si no había activas.
   */
  async revokeUnlock(type, id, revokedBy) {
    const isForecast = type === 'forecast';
    const table = isForecast ? 'forecast_unlocks' : 'what_if_unlocks';
    const key = isForecast ? 'period_id, seller_user_id' : 'seller_user_id, week_start';
    const result = await query(
      `UPDATE ${table} SET revoked_at=NOW(), revoked_by=$2
       WHERE ${ACTIVE_UNLOCK} AND (${key}) IN (SELECT ${key} FROM ${table} WHERE id=$1)
       RETURNING *`,
      [id, revokedBy]
    );
    const row = result.rows.find((r) => Number(r.id) === Number(id)) || result.rows[0] || null;
    return row && !isForecast ? { ...row, week_start: toDateString(row.week_start), revokedCount: result.rowCount } : (row ? { ...row, revokedCount: result.rowCount } : null);
  },

  /** Busca una reapertura (activa o no) para conocer su vendedor/periodo antes de revocarla (bitácora). */
  async findUnlock(type, id) {
    const table = type === 'forecast' ? 'forecast_unlocks' : 'what_if_unlocks';
    const result = await query(
      `SELECT t.*, u.first_name, u.last_name FROM ${table} t JOIN users u ON u.id=t.seller_user_id WHERE t.id=$1`, [id]
    );
    const row = result.rows[0];
    return row && row.week_start ? { ...row, week_start: toDateString(row.week_start) } : (row || null);
  },

  /** Al cerrar el mes para todos, se cierran también sus reaperturas individuales. */
  async revokeForecastUnlocksForPeriod(periodId, revokedBy) {
    const result = await query(
      `UPDATE forecast_unlocks SET revoked_at=NOW(), revoked_by=$2 WHERE period_id=$1 AND ${ACTIVE_UNLOCK} RETURNING id`,
      [periodId, revokedBy]
    );
    return result.rowCount;
  }
};

function toDateString(value) {
  if (!value) return value;
  if (value instanceof Date) {
    // pg convierte DATE a medianoche local: se usan los componentes locales.
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  return String(value).slice(0, 10);
}
