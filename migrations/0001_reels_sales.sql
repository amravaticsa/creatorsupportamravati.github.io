-- CSA Reels WhatsApp-first sales funnel
-- Apply once to the D1 database bound as DB to the Reels Sales Worker.
CREATE TABLE IF NOT EXISTS reels_conversations (
  wa_id TEXT PRIMARY KEY,
  state TEXT NOT NULL DEFAULT 'start',
  data_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reels_orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  wa_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  package TEXT NOT NULL CHECK(package IN ('basic','advanced')),
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 50),
  rate_paise INTEGER NOT NULL,
  total_paise INTEGER NOT NULL,
  advance_paise INTEGER NOT NULL,
  balance_paise INTEGER NOT NULL,
  brief TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'awaiting_advance',
  advance_link_id TEXT,
  balance_link_id TEXT,
  advance_payment_id TEXT,
  balance_payment_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reels_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reels_orders_wa_id ON reels_orders(wa_id);
CREATE INDEX IF NOT EXISTS idx_reels_orders_status ON reels_orders(status);
