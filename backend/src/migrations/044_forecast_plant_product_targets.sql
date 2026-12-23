CREATE TABLE IF NOT EXISTS public.forecast_plant_product_targets (
  id BIGSERIAL PRIMARY KEY,
  period_id BIGINT NOT NULL REFERENCES public.forecast_periods(id) ON DELETE CASCADE,
  plant_code VARCHAR(100) NOT NULL,
  plant_name VARCHAR(200) NOT NULL,
  product_key VARCHAR(320) NOT NULL,
  product_name VARCHAR(300) NOT NULL,
  uom_code VARCHAR(30) NOT NULL,
  uom_name VARCHAR(80) NOT NULL,
  quantity NUMERIC(18,6) NOT NULL CHECK (quantity >= 0),
  updated_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (period_id, plant_code, product_key, uom_code)
);
