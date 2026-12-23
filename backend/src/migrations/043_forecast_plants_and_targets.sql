-- 043: Planta por producto y metas mensuales de cantidad por planta/UDM.
CREATE TABLE IF NOT EXISTS public.forecast_client_product_plants (
  client_product_id BIGINT PRIMARY KEY REFERENCES public.forecast_client_products(id) ON DELETE CASCADE,
  plant_code VARCHAR(100) NOT NULL,
  plant_name VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forecast_client_product_plants_code
  ON public.forecast_client_product_plants(plant_code);

CREATE TABLE IF NOT EXISTS public.forecast_plant_targets (
  id BIGSERIAL PRIMARY KEY,
  period_id BIGINT NOT NULL REFERENCES public.forecast_periods(id) ON DELETE CASCADE,
  plant_code VARCHAR(100) NOT NULL,
  plant_name VARCHAR(200) NOT NULL,
  uom_code VARCHAR(30) NOT NULL,
  uom_name VARCHAR(80) NOT NULL,
  quantity NUMERIC(18,6) NOT NULL CHECK (quantity >= 0),
  updated_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (period_id, plant_code, uom_code)
);

CREATE INDEX IF NOT EXISTS idx_forecast_plant_targets_period
  ON public.forecast_plant_targets(period_id, plant_code);
