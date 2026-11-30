import { query } from '../config/database.js';

export const forecastModel = {
  async getOrCreatePeriod(year, month) {
    const result = await query(
      `INSERT INTO forecast_periods (year, month) VALUES ($1, $2)
       ON CONFLICT (year, month) DO UPDATE SET year = EXCLUDED.year
       RETURNING *`, [year, month]
    );
    return result.rows[0];
  },

  async setPeriodLock(year, month, locked, userId) {
    const period = await this.getOrCreatePeriod(year, month);
    const result = await query(
      `UPDATE forecast_periods SET is_locked=$1, locked_at=CASE WHEN $1 THEN NOW() ELSE NULL END,
       locked_by=CASE WHEN $1 THEN $2 ELSE NULL END, updated_at=NOW() WHERE id=$3 RETURNING *`,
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

  async listForecasts(periodId, sellerUserId = null) {
    const values = [periodId];
    const seller = sellerUserId ? `AND f.seller_user_id=$2` : '';
    if (sellerUserId) values.push(sellerUserId);
    const result = await query(
      `SELECT f.*, u.first_name, u.last_name, u.odoo_user_id
       FROM forecast_entries f JOIN users u ON u.id=f.seller_user_id
       WHERE f.period_id=$1 ${seller} ORDER BY u.first_name, f.customer_name`, values
    );
    return result.rows;
  },

  async upsertForecast({ periodId, sellerUserId, partnerId, customerName, amount, updatedBy }) {
    const result = await query(
      `INSERT INTO forecast_entries (period_id,seller_user_id,odoo_partner_id,customer_name,amount,updated_by)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (period_id,seller_user_id,odoo_partner_id) DO UPDATE
       SET customer_name=EXCLUDED.customer_name, amount=EXCLUDED.amount, updated_by=EXCLUDED.updated_by, updated_at=NOW()
       RETURNING *`, [periodId, sellerUserId, partnerId, customerName, amount, updatedBy]
    );
    return result.rows[0];
  },

  async listWhatIf(from, to, sellerUserId = null) {
    const values = [from, to];
    let seller = '';
    if (sellerUserId) { values.push(sellerUserId); seller = `AND w.seller_user_id=$3`; }
    const result = await query(
      `SELECT w.*, u.first_name, u.last_name, u.odoo_user_id
       FROM what_if_commitments w JOIN users u ON u.id=w.seller_user_id
       WHERE w.week_start BETWEEN $1 AND $2 ${seller}
       ORDER BY w.week_start DESC, u.first_name, w.customer_name`, values
    );
    return result.rows;
  },

  async upsertWhatIf({ sellerUserId, partnerId, customerName, weekStart, amount, updatedBy }) {
    const result = await query(
      `INSERT INTO what_if_commitments (seller_user_id,odoo_partner_id,customer_name,week_start,amount,updated_by)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (seller_user_id,odoo_partner_id,week_start) DO UPDATE
       SET customer_name=EXCLUDED.customer_name, amount=EXCLUDED.amount, updated_by=EXCLUDED.updated_by, updated_at=NOW()
       RETURNING *`, [sellerUserId, partnerId, customerName, weekStart, amount, updatedBy]
    );
    return result.rows[0];
  }
};

