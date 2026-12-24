import { odooService } from '../services/odooService.js';

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

const ODOO_NOT_CONFIGURED_MESSAGE = 'La integración con Odoo no está configurada. Contacta al administrador.';
const ODOO_UNAVAILABLE_MESSAGE = 'No fue posible consultar la facturación de Odoo. Inténtalo de nuevo en unos minutos.';

const REFRESH_COOLDOWN_MS = 30_000;
const lastRefreshByUser = new Map();

export const salesController = {
  async config(req, res, next) {
    try {
      res.json(odooService.getPublicConfig());
    } catch (error) { next(error); }
  },

  async list(req, res) {
    try {
      const from = isoDate.test(String(req.query.from || '')) ? req.query.from : null;
      const to = isoDate.test(String(req.query.to || '')) ? req.query.to : null;
      if (from && to && from > to) return res.status(400).json({ error: 'La fecha inicial debe ser anterior a la final' });
      // "Actualizar" ignora la caché de Odoo: se permite una vez cada 30 s por usuario para no saturar Odoo.
      const userKey = String(req.user?.id ?? req.ip);
      const now = Date.now();
      const wantsRefresh = req.query.refresh === 'true';
      const refreshAllowed = wantsRefresh && now - (lastRefreshByUser.get(userKey) || 0) >= REFRESH_COOLDOWN_MS;
      if (refreshAllowed) {
        lastRefreshByUser.set(userKey, now);
        if (lastRefreshByUser.size > 500) lastRefreshByUser.delete(lastRefreshByUser.keys().next().value);
      }
      const data = await odooService.getCustomerInvoices({
        from,
        to,
        includeLines: req.query.includeLines !== 'false',
        forceRefresh: refreshAllowed
      });
      const stale = Date.now() - Date.parse(data.fetchedAt) > 5 * 60_000;
      if (!wantsRefresh && !stale && req.query.fetchedAt === data.fetchedAt) return res.status(204).end();
      res.json({ ...data, stale });
    } catch (error) {
      if (error.code === 'ODOO_NOT_CONFIGURED') {
        return res.status(503).json({ error: ODOO_NOT_CONFIGURED_MESSAGE, message: ODOO_NOT_CONFIGURED_MESSAGE, code: error.code });
      }
      // Errores de Odoo (credenciales, red, RPC): se registran y se responde un texto genérico en español.
      console.error('Sales/Odoo error:', error);
      res.status(502).json({ error: ODOO_UNAVAILABLE_MESSAGE, message: ODOO_UNAVAILABLE_MESSAGE });
    }
  }
};
