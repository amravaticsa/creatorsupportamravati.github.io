-- Capture the customer's production requirements for the WhatsApp Reels editing funnel.
ALTER TABLE reels_orders ADD COLUMN video_type TEXT NOT NULL DEFAULT '';
ALTER TABLE reels_orders ADD COLUMN language TEXT NOT NULL DEFAULT '';
ALTER TABLE reels_orders ADD COLUMN location TEXT NOT NULL DEFAULT '';
ALTER TABLE reels_orders ADD COLUMN platform_purpose TEXT NOT NULL DEFAULT '';
