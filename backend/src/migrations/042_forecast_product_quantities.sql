-- 042: Productos y cantidades decimales para Forecast mensual y What-if semanal.
-- Los productos pueden venir de Odoo o capturarse manualmente. La UDM queda fija
-- en la relacion vendedor-cliente-producto para mantener comparables los periodos.

CREATE TABLE IF NOT EXISTS public.forecast_client_products (
  id BIGSERIAL PRIMARY KEY,
  seller_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  odoo_partner_id INTEGER NOT NULL,
  source VARCHAR(10) NOT NULL CHECK (source IN ('odoo', 'manual')),
  odoo_product_id INTEGER,
  product_name VARCHAR(300) NOT NULL,
  uom_code VARCHAR(30) NOT NULL,
  uom_name VARCHAR(80) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((source = 'odoo' AND odoo_product_id IS NOT NULL) OR (source = 'manual' AND odoo_product_id IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_forecast_client_odoo_product
  ON public.forecast_client_products(seller_user_id, odoo_partner_id, odoo_product_id)
  WHERE odoo_product_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_forecast_client_manual_product
  ON public.forecast_client_products(seller_user_id, odoo_partner_id, lower(product_name), uom_code)
  WHERE odoo_product_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_forecast_client_products_owner
  ON public.forecast_client_products(seller_user_id, odoo_partner_id) WHERE active;

CREATE TABLE IF NOT EXISTS public.forecast_product_entries (
  id BIGSERIAL PRIMARY KEY,
  period_id BIGINT NOT NULL REFERENCES public.forecast_periods(id) ON DELETE CASCADE,
  client_product_id BIGINT NOT NULL REFERENCES public.forecast_client_products(id) ON DELETE CASCADE,
  quantity NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (period_id, client_product_id)
);

CREATE TABLE IF NOT EXISTS public.what_if_product_commitments (
  id BIGSERIAL PRIMARY KEY,
  client_product_id BIGINT NOT NULL REFERENCES public.forecast_client_products(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  quantity NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (client_product_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_forecast_product_entries_period ON public.forecast_product_entries(period_id);
CREATE INDEX IF NOT EXISTS idx_what_if_product_week ON public.what_if_product_commitments(week_start, client_product_id);
