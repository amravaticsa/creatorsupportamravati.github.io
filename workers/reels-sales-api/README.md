# CSA Reels WhatsApp Sales Worker

## Flow
Customer can start on the Reels Editing page or message the CSA WhatsApp number. The website sends a structured `BOOK_REELS|basic|quantity` or `BOOK_REELS|advanced|quantity` message, and the bot resumes at the name step. WhatsApp-only customers choose Basic (₹299/Reel) or Advanced (₹599/Reel) -> quantity 1–50 -> name -> email -> brief -> confirm quotation -> receive secure CSA checkout URL. The checkout page creates a Razorpay Order through the existing `csa-payment-api` Worker, opens Razorpay Checkout, and sends the payment response back to the Reels Worker. The Reels Worker delegates signature and capture verification to the existing payment API before changing order status. The same flow is used for the final balance. Admin can send editing/preview/delivery updates and issue the balance link through the authenticated admin endpoint.

## Staging deployment created
- Worker: `csa-reels-sales-api`
- Staging URL: `https://csa-reels-sales-api.creatorsupportamravati.workers.dev`
- Staging D1: `csa-reels-sales-staging`
- Staging D1 ID: `22188bc7-c51c-41b6-8223-70f7bdff84b9`
- D1 binding: `DB`
- The staging database is separate from the existing production `csa-orders` database. The public Reels page routes bookings into this WhatsApp funnel; it does not create generic direct-payment orders.

## D1
Apply `migrations/0001_reels_sales.sql`, `migrations/0002_reels_inbound_dedup.sql`, `migrations/0003_reels_checkout_orders.sql`, and `migrations/0004_reels_checkout_refresh.sql`, and `migrations/0005_reels_order_integrity.sql`, and `migrations/0006_reels_revision_lifecycle.sql`, and `migrations/0007_reels_customer_brief.sql` to the D1 database bound as `DB`. Migration `0002` is required by the current Worker to deduplicate Meta webhook retries. It has been applied to the staging D1 database.

## Worker bindings and secrets
- D1 binding: `DB` -> CSA orders database.
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`
- `META_APP_SECRET`, `META_VERIFY_TOKEN`
- `CSA_PAYMENT_API_URL` (non-secret URL; defaults to the existing CSA Payment API Worker). Staging checkout is disabled by default when this resolves to the live Payment API.
- `CSA_ALLOW_LIVE_PAYMENTS` (must be explicitly set to the string `true` before using the live Payment API; do not enable it in staging). A separate test Payment API URL can be configured for safe end-to-end testing without enabling live payments.
- `CSA_ADMIN_TOKEN` (long random token; use only from secured admin tooling)
- Optional `WHATSAPP_TEMPLATE_LANGUAGE` (defaults to `en`).
- The conversation bot sends automated replies while the customer-initiated WhatsApp 24-hour service window is open. For business-initiated updates outside that window, approved Meta templates must be used; the current Worker status updates are text replies, so those notifications must be sent within the active window until template delivery is wired and tested.

## Webhook setup
- Meta WhatsApp webhook callback: `https://<worker-host>/api/whatsapp-webhook`; verify token must match `META_VERIFY_TOKEN`; subscribe to `messages`.
- Reels payments use the existing CSA Razorpay Checkout API; no separate Razorpay Payment Link webhook secret is needed for this checkout flow. The payment API verifies the Razorpay signature and confirms the captured payment server-side.
- Ensure WhatsApp Cloud API app is live, phone number is registered, and business-initiated templates are approved where applicable. Replies inside the customer-initiated 24-hour service window use text messages.

## Admin endpoints
Admin dashboard: `/reels-sales-admin.html` (set its API constant to the deployed Worker URL before use). Protect access to this page and never share the admin token.

POST `/api/admin/order`, header `Authorization: Bearer <CSA_ADMIN_TOKEN>`
- `{"orderCode":"CSA-RL-...","action":"status","status":"editing"}`
- status values: `editing`, `preview`, `delivered`
- `{"orderCode":"CSA-RL-...","action":"balance_link"}` (only after verified advance payment)

## Safety / rollout
Do not bind the live D1 or replace an existing Worker until the migration has been reviewed and applied with a backup. Test Meta signature validation, duplicate WhatsApp webhook delivery, Razorpay Checkout signature/capture verification through the shared Payment API, wrong amounts, and admin authentication in staging before production. The existing payment worker is not replaced by this worker.


## Current activation status
The staging Worker and D1 schema have been provisioned. Checkout creation remains disabled while the default live Payment API is selected; it requires a separate test Payment API URL or explicit live-payment activation. The inbound-message deduplication and checkout-reference migrations have also been applied to staging, and the updated Worker build includes inbound-message and payment-state idempotency guards, prefilled website-to-WhatsApp booking, and a conditional D1 reservation that prevents concurrent checkout requests from creating duplicate Razorpay Orders. The Worker source is deployed with the D1 binding and workers.dev subdomain enabled. Migration `0007` adds required customer production-brief fields (video type, language, location, platform/purpose), and the WhatsApp conversation now collects these before quotation confirmation. The integration is not yet operational until the required secret values are set in Cloudflare and the Meta and Razorpay webhook settings are completed and end-to-end tested. Do not copy production secrets into a staging environment without reviewing the access scope.
