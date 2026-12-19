-- Razorpay Checkout order references for the shared CSA payment API flow.
ALTER TABLE reels_orders ADD COLUMN advance_payment_order_id TEXT;
ALTER TABLE reels_orders ADD COLUMN balance_payment_order_id TEXT;
ALTER TABLE reels_orders ADD COLUMN advance_payment_draft_code TEXT;
ALTER TABLE reels_orders ADD COLUMN balance_payment_draft_code TEXT;
