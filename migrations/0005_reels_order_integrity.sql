-- Enforce the Reels order lifecycle and prevent payment reference reuse.
CREATE UNIQUE INDEX IF NOT EXISTS idx_reels_advance_payment_order_id
  ON reels_orders(advance_payment_order_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reels_balance_payment_order_id
  ON reels_orders(balance_payment_order_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reels_advance_payment_id
  ON reels_orders(advance_payment_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reels_balance_payment_id
  ON reels_orders(balance_payment_id);

CREATE TRIGGER IF NOT EXISTS trg_reels_valid_status_transition
BEFORE UPDATE OF status ON reels_orders
WHEN OLD.status <> NEW.status
 AND NOT (
   (OLD.status = 'awaiting_advance' AND NEW.status = 'advance_paid')
   OR (OLD.status = 'advance_paid' AND NEW.status IN ('editing_started','balance_due'))
   OR (OLD.status = 'editing_started' AND NEW.status IN ('preview_shared','balance_due'))
   OR (OLD.status = 'preview_shared' AND NEW.status = 'balance_due')
   OR (OLD.status = 'balance_due' AND NEW.status = 'fully_paid')
   OR (OLD.status = 'fully_paid' AND NEW.status = 'delivered')
 )
BEGIN
  SELECT RAISE(ABORT, 'Invalid Reels order status transition');
END;
