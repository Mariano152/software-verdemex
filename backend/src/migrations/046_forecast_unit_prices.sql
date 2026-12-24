ALTER TABLE forecast_product_entries ADD COLUMN IF NOT EXISTS unit_price numeric(18,6) CHECK (unit_price >= 0);
ALTER TABLE what_if_product_commitments ADD COLUMN IF NOT EXISTS unit_price numeric(18,6) CHECK (unit_price >= 0);
