-- Deduplicate inbound WhatsApp messages because Meta retries webhook deliveries.
CREATE TABLE IF NOT EXISTS reels_inbound_messages (
  message_id TEXT PRIMARY KEY,
  wa_id TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reels_inbound_messages_received_at
  ON reels_inbound_messages(received_at);
