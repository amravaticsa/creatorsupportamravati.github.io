-- Persist the public Razorpay key id so checkout can be safely reopened after refresh.
ALTER TABLE reels_orders ADD COLUMN advance_payment_key_id TEXT;
ALTER TABLE reels_orders ADD COLUMN balance_payment_key_id TEXT;
