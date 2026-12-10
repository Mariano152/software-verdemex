-- 041: Reaperturas temporales por vendedor del forecast mensual y del what-if semanal.
-- Solo agrega tablas e índices nuevos (idempotente). No modifica ni borra datos existentes.
-- Una reapertura está activa si revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW()).
-- expires_at NULL = "Hasta que lo cierre" (un administrador la cierra manualmente).
-- Autocontenido: se puede pegar tal cual en el editor SQL. Requiere las tablas de la 040 (forecast_periods, users).

BEGIN;

CREATE TABLE IF NOT EXISTS public.forecast_unlocks (
  id BIGSERIAL PRIMARY KEY,
  period_id BIGINT NOT NULL REFERENCES public.forecast_periods(id) ON DELETE CASCADE,
  seller_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  granted_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_forecast_unlocks_period_seller
  ON public.forecast_unlocks(period_id, seller_user_id)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.what_if_unlocks (
  id BIGSERIAL PRIMARY KEY,
  seller_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL CHECK (EXTRACT(ISODOW FROM week_start) = 1),
  granted_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_what_if_unlocks_seller_week
  ON public.what_if_unlocks(seller_user_id, week_start)
  WHERE revoked_at IS NULL;

COMMIT;
