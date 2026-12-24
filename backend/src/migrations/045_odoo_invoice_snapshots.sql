CREATE TABLE IF NOT EXISTS odoo_invoice_snapshots (
  cache_key text PRIMARY KEY,
  fetched_at timestamptz NOT NULL,
  payload jsonb NOT NULL
);
