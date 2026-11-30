ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS odoo_user_id INTEGER;

ALTER TABLE public.users
DROP CONSTRAINT IF EXISTS chk_users_role;

ALTER TABLE public.users
ADD CONSTRAINT chk_users_role
CHECK (role IN ('admin', 'operador', 'conductor', 'vendedor'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_odoo_user_id
  ON public.users(odoo_user_id)
  WHERE odoo_user_id IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.forecast_periods (
  id BIGSERIAL PRIMARY KEY,
  year INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  locked_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (year, month)
);

CREATE TABLE IF NOT EXISTS public.forecast_entries (
  id BIGSERIAL PRIMARY KEY,
  period_id BIGINT NOT NULL REFERENCES public.forecast_periods(id) ON DELETE CASCADE,
  seller_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  odoo_partner_id INTEGER NOT NULL,
  customer_name VARCHAR(300) NOT NULL,
  amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (period_id, seller_user_id, odoo_partner_id)
);

CREATE TABLE IF NOT EXISTS public.what_if_commitments (
  id BIGSERIAL PRIMARY KEY,
  seller_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  odoo_partner_id INTEGER NOT NULL,
  customer_name VARCHAR(300) NOT NULL,
  week_start DATE NOT NULL,
  amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (seller_user_id, odoo_partner_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_forecast_entries_period_seller ON public.forecast_entries(period_id, seller_user_id);
CREATE INDEX IF NOT EXISTS idx_what_if_seller_week ON public.what_if_commitments(seller_user_id, week_start);

