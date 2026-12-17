import { query } from '../config/database.js';

export const userModel = {
  /**
   * Busca al usuario para iniciar sesión. Si el identificador parece un correo
   * (contiene '@') se busca primero por email; si no, primero por username.
   * Así un username nunca puede "robar" el correo de otra cuenta. La búsqueda
   * en la otra columna solo se usa como respaldo para datos históricos.
   */
  async findByIdentifier(identifier) {
    const value = String(identifier || '').trim();
    if (!value) return undefined;
    const looksLikeEmail = value.includes('@');
    const primary = looksLikeEmail ? this.findByEmail : this.findByUsername;
    const fallback = looksLikeEmail ? this.findByUsername : this.findByEmail;
    return (await primary.call(this, value)) || (await fallback.call(this, value));
  },

  async findByEmail(email) {
    const result = await query(
      `SELECT id, email, username, first_name, last_name, password, role, driver_id, odoo_user_id, permissions, created_at
       FROM users
       WHERE LOWER(email) = LOWER($1)
         AND deleted_at IS NULL`,
      [email]
    );
    return result.rows[0];
  },

  async findByUsername(username) {
    const result = await query(
      `SELECT id, email, username, first_name, last_name, password, role, driver_id, odoo_user_id, permissions, created_at
       FROM users
       WHERE LOWER(username) = LOWER($1)
         AND deleted_at IS NULL`,
      [username]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await query(
      `SELECT
         u.id,
         u.email,
         u.username,
         u.first_name,
         u.last_name,
         u.role,
         u.driver_id,
         u.odoo_user_id,
         u.permissions,
         u.created_at,
         u.updated_at,
         d.nombre AS driver_name
       FROM users u
       LEFT JOIN conductores d
         ON d.id = u.driver_id
        AND d.deleted_at IS NULL
       WHERE u.id = $1
         AND u.deleted_at IS NULL`,
      [id]
    );
    return result.rows[0];
  },

  async findCredentialsById(id) {
    const result = await query(
      `SELECT id, password
       FROM users
       WHERE id = $1
         AND deleted_at IS NULL`,
      [id]
    );
    return result.rows[0];
  },

  async updateOwnPassword(id, hashedPassword) {
    const result = await query(
      `UPDATE users
       SET password = $1, updated_at = NOW()
       WHERE id = $2
         AND deleted_at IS NULL
       RETURNING id`,
      [hashedPassword, id]
    );
    return Boolean(result.rows[0]);
  },

  async listUsers() {
    const result = await query(
      `SELECT
         u.id,
         u.email,
         u.username,
         u.first_name,
         u.last_name,
         u.role,
         u.driver_id,
         u.odoo_user_id,
         u.permissions,
         u.created_at,
         u.updated_at,
         d.nombre AS driver_name
       FROM users u
       LEFT JOIN conductores d
         ON d.id = u.driver_id
        AND d.deleted_at IS NULL
       WHERE u.deleted_at IS NULL
       ORDER BY u.created_at DESC, u.id DESC`
    );
    return result.rows;
  },

  async create({ email, username, firstName, lastName, hashedPassword, role, driverId = null, odooUserId = null, permissions = [] }) {
    const result = await query(
      `INSERT INTO users (email, username, first_name, last_name, password, role, driver_id, odoo_user_id, permissions, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, NOW(), NOW())
       RETURNING id, email, username, first_name, last_name, role, driver_id, odoo_user_id, permissions, created_at`,
      [email, username, firstName, lastName, hashedPassword, role, driverId, odooUserId, JSON.stringify(permissions)]
    );
    return result.rows[0];
  },

  async update(userId, { email, username, firstName, lastName, role, driverId = null, odooUserId = null, hashedPassword = null, permissions = [] }) {
    const result = await query(
      `UPDATE users
       SET email = $1,
           username = $2,
           first_name = $3,
           last_name = $4,
           role = $5,
           driver_id = $6,
           odoo_user_id = $7,
           password = COALESCE($8, password),
           permissions = $9::jsonb,
           updated_at = NOW()
       WHERE id = $10
         AND deleted_at IS NULL
       RETURNING id, email, username, first_name, last_name, role, driver_id, odoo_user_id, permissions, created_at, updated_at`,
      [email, username, firstName, lastName, role, driverId, odooUserId, hashedPassword, JSON.stringify(permissions), userId]
    );
    return result.rows[0] || null;
  },

  async emailExists(email, excludeId = null) {
    const params = [email];
    let sql = 'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL';

    if (excludeId) {
      params.push(excludeId);
      sql += ` AND id <> $${params.length}`;
    }

    const result = await query(sql, params);
    return result.rows.length > 0;
  },

  async usernameExists(username, excludeId = null) {
    const params = [username];
    let sql = 'SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND deleted_at IS NULL';

    if (excludeId) {
      params.push(excludeId);
      sql += ` AND id <> $${params.length}`;
    }

    const result = await query(sql, params);
    return result.rows.length > 0;
  },

  /**
   * Indica si el valor ya se usa como email O username de otro usuario
   * (unicidad cruzada entre ambas columnas).
   */
  async identifierInUse(value, excludeId = null) {
    const params = [value];
    let sql = 'SELECT id FROM users WHERE (LOWER(email) = LOWER($1) OR LOWER(username) = LOWER($1)) AND deleted_at IS NULL';

    if (excludeId) {
      params.push(excludeId);
      sql += ` AND id <> $${params.length}`;
    }

    const result = await query(sql, params);
    return result.rows.length > 0;
  },

  async driverUserExists(driverId, excludeId = null) {
    const params = [driverId];
    let sql = 'SELECT id FROM users WHERE driver_id = $1 AND deleted_at IS NULL';

    if (excludeId) {
      params.push(excludeId);
      sql += ` AND id <> $${params.length}`;
    }

    const result = await query(sql, params);
    return result.rows.length > 0;
  },

  /** Cuentas activas (de cualquier rol) ya vinculadas a un usuario de Odoo. */
  async listOdooLinkedUsers() {
    const result = await query(
      'SELECT id, first_name, last_name, odoo_user_id FROM users WHERE odoo_user_id IS NOT NULL AND deleted_at IS NULL'
    );
    return result.rows;
  },

  async odooUserExists(odooUserId, excludeId = null) {
    const params = [odooUserId];
    let sql = 'SELECT id FROM users WHERE odoo_user_id = $1 AND deleted_at IS NULL';
    if (excludeId) { params.push(excludeId); sql += ` AND id <> $${params.length}`; }
    const result = await query(sql, params);
    return result.rows.length > 0;
  },

  async updateLastLogin(userId) {
    await query(
      'UPDATE users SET updated_at = NOW() WHERE id = $1',
      [userId]
    );
  },

  async softDelete(userId) {
    await query(
      'UPDATE users SET deleted_at = NOW() WHERE id = $1',
      [userId]
    );
  }
};
