# CSA Reels WhatsApp Sales Worker

## Flow
Customer sends a WhatsApp message to the CSA business number -> chooses Basic (₹299/Reel) or Advanced (₹599/Reel) -> quantity 1–50 -> name -> email -> brief -> receives a fixed quotation and a Razorpay 50% advance payment link. A verified Razorpay `payment_link.paid` webhook marks the advance paid. Admin can send editing/preview/delivery updates and issue the balance link through the authenticated admin endpoint.

## D1
Apply `migrations/0001_reels_sales.sql` to the D1 database bound as `DB`.

## Worker bindings and secrets
- D1 binding: `DB` -> CSA orders database.
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`
- `META_APP_SECRET`, `META_VERIFY_TOKEN`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `CSA_ADMIN_TOKEN` (long random token; use only from secured admin tooling)
- Optional `WHATSAPP_TEMPLATE_LANGUAGE` (defaults to `en`).
- The conversation bot sends automated replies while the customer-initiated WhatsApp 24-hour service window is open. For business-initiated updates outside that window, approved Meta templates must be used; the current Worker status updates are text replies, so those notifications must be sent within the active window until template delivery is wired and tested.

## Webhook setup
- Meta WhatsApp webhook callback: `https://<worker-host>/api/whatsapp-webhook`; verify token must match `META_VERIFY_TOKEN`; subscribe to `messages`.
- Razorpay webhook callback: `https://<worker-host>/api/razorpay-webhook`; configure secret as `RAZORPAY_WEBHOOK_SECRET`; subscribe to `payment_link.paid`.
- Ensure WhatsApp Cloud API app is live, phone number is registered, and business-initiated templates are approved where applicable. Replies inside the customer-initiated 24-hour service window use text messages.

## Admin endpoints
Admin dashboard: `/reels-sales-admin.html` (set its API constant to the deployed Worker URL before use). Protect access to this page and never share the admin token.

POST `/api/admin/order`, header `Authorization: Bearer <CSA_ADMIN_TOKEN>`
- `{"orderCode":"CSA-RL-...","action":"status","status":"editing"}`
- status values: `editing`, `preview`, `delivered`
- `{"orderCode":"CSA-RL-...","action":"balance_link"}` (only after verified advance payment)

## Safety / rollout
Do not bind the live D1 or replace an existing Worker until the migration has been reviewed and applied with a backup. Test Meta signature validation, Razorpay webhook signatures, duplicate webhook delivery, wrong amounts, and admin authentication in staging before production. The existing payment worker is not replaced by this worker.
