import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
const header = source.split("\n", 1)[0];

test("Global API responses retain noindex headers from the latest staging deployment", () => {
  assert.ok(header.includes("x-robots-tag"));
  assert.ok(header.includes("noindex, nofollow, noarchive"));
  assert.ok(source.includes('ch={"x-robots-tag":"noindex, nofollow, noarchive","vary":"Origin","access-control-allow-methods":"GET,POST,PUT,PATCH,OPTIONS",'));
});

test("API request path normalization removes all trailing slashes", () => {
  assert.ok(source.includes(String.raw`p=u.pathname.replace(/\/+$/,""),m=req.method`));
  assert.ok(source.includes(String.raw`const p=new URL(req.url).pathname.replace(/\/+$/,""),m=req.method`));
});

test("Editor password changes retain the deployed complexity policy", () => {
  assert.ok(source.includes('!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/[0-9]/.test(password)||!/[^A-Za-z0-9]/.test(password)'));
});

test("Finance payout transitions revalidate accepted offer, assignment and QC integrity", () => {
  assert.ok(source.includes("o.status='accepted' AND o.project_id=? AND o.editor_id=? AND o.proposed_fee_minor=? AND o.fee_currency=?"));
  assert.ok(source.includes("s.qc_status='approved') LIMIT 1"));
  assert.ok(source.includes("payout_integrity_mismatch"));
});

test("Finance payout approval and paid confirmation use compare-and-set guards", () => {
  assert.ok(source.includes("WHERE id=? AND status='pending_approval'"));
  assert.ok(source.includes("WHERE id=? AND status='approved'"));
  assert.ok(source.includes("payout_state_conflict"));
  assert.ok(source.includes('const expectedStatus=action==="approve"?"approved":"paid"'));
  assert.ok(source.includes("updated.status!==expectedStatus"));
});

test("Idempotent payout creation verifies the existing payout against the accepted offer", () => {
  assert.ok(source.includes("existing.project_id!==eligible.project_id"));
  assert.ok(source.includes("existing.editor_id!==eligible.editor_id"));
  assert.ok(source.includes("Number(existing.amount_minor)!==Number(eligible.amount_minor)"));
  assert.ok(source.includes('existing.currency!==eligible.currency'));
  assert.ok(source.includes("Existing payout does not match the currently accepted offer"));
});

test("Finance payouts require client-approved completed project and completed assignment", () => {
  assert.ok(source.includes("JOIN assignments x ON x.offer_id=o.id AND x.editor_id=o.editor_id AND x.status='completed' JOIN projects p ON p.id=o.project_id AND p.status='completed'"));
  assert.ok(source.includes("JOIN projects p ON p.id=o.project_id AND p.status='completed' WHERE o.id=? AND o.status='accepted' AND o.project_id=?"));
});

test("Client Razorpay verification uses compare-and-set and verifies the persisted payment ledger", () => {
  assert.ok(source.includes("AND (provider_payment_id IS NULL OR provider_payment_id=?)"));
  assert.ok(source.includes('latest?.status!=="succeeded"||latest.provider_payment_id!==paymentId'));
  assert.ok(source.includes("payment_verification_conflict"));
  assert.ok(source.includes("verified.status!==\"succeeded\"||verified.provider_payment_id!==paymentId||verified.quote_id!==record.quote_id"));
  assert.ok(source.includes("payment_ledger_conflict"));
  assert.ok(source.includes("quote_payment_summary_conflict"));
});

test("Editor deposit verification guards payment, ledger and offer transitions as one checked batch", () => {
  assert.ok(source.includes("AND (provider_payment_id IS NULL OR provider_payment_id=?)"));
  assert.ok(source.includes("settled?.[0]?.meta?.changes"));
  assert.ok(source.includes("settled?.[1]?.meta?.changes"));
  assert.ok(source.includes("settled?.[2]?.meta?.changes"));
  assert.ok(source.includes("settled?.[3]?.meta?.changes"));
  assert.ok(source.includes("deposit_verification_conflict"));
  assert.ok(source.includes("deposit_ledger_conflict"));
  assert.ok(source.includes("offerState?.status!==\"ready_for_assignment\""));
});

test("Razorpay captured webhooks cannot overwrite a different payment or skip ledger reconciliation", () => {
  assert.ok(source.includes("record.status===\"succeeded\"&&record.provider_payment_id!==pid"));
  assert.ok(source.includes("webhook_payment_conflict"));
  assert.ok(source.includes("webhook_payment_ledger_conflict"));
  assert.ok(source.includes("webhook_deposit_ledger_conflict"));
  assert.ok(source.includes("webhook_quote_summary_conflict"));
  assert.ok(source.includes("SELECT editor_id,project_id,offer_id,entry_type,amount_minor,currency FROM deposit_ledger WHERE payment_id=?"));
  assert.ok(source.includes('exactEntry("deposit_received")'));
  assert.ok(source.includes('exactEntry("deposit_locked")'));
});

test("Exact duplicate Razorpay refund webhooks can recover interrupted processing without accepting payload conflicts", () => {
  assert.ok(source.includes("const priorEvent=await env.DB.prepare(\"SELECT event_type,payment_id,payload_json FROM payment_webhook_events WHERE event_id=? AND provider='razorpay'\")"));
  assert.ok(source.includes("priorEvent.event_type!==event"));
  assert.ok(source.includes("priorEvent.payment_id!==clientPayment.id"));
  assert.ok(source.includes("priorEvent.payment_id!==payment.id"));
  assert.ok(source.includes("priorEvent.payload_json!==eventPayload"));
  assert.ok(source.includes("webhook_event_conflict"));
  assert.ok(source.includes("Exact duplicate payloads are safely reprocessed"));
});

test("Editor deposit refund webhooks cannot regress processed or failed terminal states", () => {
  assert.ok(source.includes("status=CASE WHEN status IN ('processed','failed') THEN status ELSE ? END"));
  assert.ok(source.includes("status='unknown',provider_response=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND payment_id=? AND status NOT IN ('processed','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?)"));
  assert.ok(source.includes("persistedRefund.provider_refund_id!==refundEntity.id"));
  assert.ok(source.includes("const finalStatus=persistedRefund.status"));
});

test("Editor deposit refund webhook requires one exact refund request and exact single refund ledger row", () => {
  assert.ok(source.includes("const refundRows=await env.DB.prepare(\"SELECT id,provider_refund_id,status,amount_minor,currency,editor_id,project_id FROM editor_deposit_refunds WHERE payment_id=?\")"));
  assert.ok(source.includes("refundRows?.results?.length===1?refundRows.results[0]:null"));
  assert.ok(source.includes("Number(refund.amount_minor)===Number(payment.amount_minor)"));
  assert.ok(source.includes("sourceMatches=refund.editor_id===payment.user_id&&refund.project_id===payment.project_id"));
  assert.ok(source.includes("SELECT provider_refund_id,status,amount_minor,currency,editor_id,project_id FROM editor_deposit_refunds WHERE id=? AND payment_id=?"));
  assert.ok(source.includes("COUNT(*) OVER() AS records,(SELECT COUNT(*) FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_released') AS release_records FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_refunded'"));
  assert.ok(source.includes("Number(ledger.release_records)!==0"));
  assert.ok(source.includes("Number(ledger.records)!==1"));
  assert.ok(source.includes("entry_type IN ('deposit_released','deposit_refunded')"));
});

test("Editor deposit refund webhook verifies the exact refund ledger and persisted payment status", () => {
  assert.ok(source.includes("webhook_refund_ledger_conflict"));
  assert.ok(source.includes("ledger.amount_minor)!==Number(payment.amount_minor)"));
  assert.ok(source.includes("ledger.editor_id!==payment.user_id"));
  assert.ok(source.includes("ledger.project_id!==payment.project_id"));
  assert.ok(source.includes("ledger.offer_id!==payment.offer_id"));
  assert.ok(source.includes("webhook_refund_payment_conflict"));
  assert.ok(source.includes('persistedPayment?.status!=="refunded"'));
});

test("Editor deposit refund API treats ambiguous provider responses as unknown, not failed", () => {
  assert.ok(source.includes('const uncertain=response.status===409||response.status>=500'));
  assert.ok(source.includes('const next=uncertain?"unknown":"failed"'));
  assert.ok(source.includes("idempotency_key:idempotencyKey"));
  assert.ok(source.includes("WHERE id=? AND status='requesting'"));
});

test("Editor deposit refund API verifies persisted provider identity and refund amount", () => {
  assert.ok(source.includes("persistedRefund.provider_refund_id!==payload.id"));
  assert.ok(source.includes("Number(persistedRefund.amount_minor)!==Number(payment.amount_minor)"));
  assert.ok(source.includes("refund_persistence_conflict"));
  assert.ok(source.includes("refund_ledger_conflict"));
});

test("Immediate processed editor deposit refunds reconcile payment and exact ledger before success", () => {
  assert.ok(source.includes("WHERE id=? AND status IN ('succeeded','refunded')"));
  assert.ok(source.includes("persistedPayment?.status!==\"refunded\""));
  assert.ok(source.includes("ledger.editor_id!==payment.user_id"));
  assert.ok(source.includes("ledger.project_id!==payment.project_id"));
  assert.ok(source.includes("ledger.offer_id!==payment.offer_id"));
});

test("Client refund webhook fallback requires one unique request and validates client/project identity", () => {
  assert.ok(source.includes("const refundRows=requestId?await env.DB.prepare(\"SELECT * FROM client_refund_requests WHERE id=? AND payment_id=?\").bind(requestId,clientPayment.id).all():await env.DB.prepare(\"SELECT * FROM client_refund_requests WHERE payment_id=? AND provider_refund_id=?\").bind(clientPayment.id,refundEntity.id).all()"));
  assert.ok(source.includes("refundRows?.results?.length===1?refundRows.results[0]:null"));
  assert.ok(source.includes("sourceMatches=refund.client_id===clientPayment.user_id&&refund.project_id===clientPayment.project_id"));
});

test("Client refund webhooks bind provider events to the exact CSA refund request", () => {
  assert.ok(source.includes("refundEntity.notes?.csa_refund_request_id"));
  assert.ok(source.includes("WHERE id=? AND payment_id=?"));
  assert.ok(source.includes("client_refund_webhook_mismatch"));
  assert.ok(source.includes("client_refund_webhook_conflict"));
  assert.ok(source.includes("refundIdMatches=!refund.provider_refund_id||refund.provider_refund_id===refundEntity.id"));
});

test("Refund webhook mismatches cannot downgrade terminal states or overwrite another provider refund identity", () => {
  assert.ok(source.includes("WHERE id=? AND status NOT IN ('processed','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?)"));
  assert.ok(source.includes("WHERE id=? AND payment_id=? AND status NOT IN ('processed','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?)"));
  assert.ok(source.includes("const mismatchRefund=await env.DB.prepare(\"SELECT status FROM client_refund_requests WHERE id=? AND payment_id=?\").bind(refund.id,clientPayment.id).first()"));
  assert.ok(source.includes("const mismatchRefund=await env.DB.prepare(\"SELECT status FROM editor_deposit_refunds WHERE id=? AND payment_id=?\").bind(refund.id,payment.id).first()"));
  assert.ok(source.includes("refund_status:mismatchRefund?.status||refund.status"));
});

test("Client refund webhooks preserve terminal states and verify payment refund totals", () => {
  assert.ok(source.includes("status=CASE WHEN status IN ('processed','failed') THEN status ELSE ? END"));
  assert.ok(source.includes("WHERE id=? AND (provider_refund_id IS NULL OR provider_refund_id=?)"));
  assert.ok(source.includes("SUM(amount_minor),0) AS total FROM client_refund_requests WHERE payment_id=? AND status='processed'"));
  assert.ok(source.includes("UPDATE payments SET status=CASE WHEN (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')>=amount_minor THEN 'refunded' ELSE 'partially_refunded' END"));
  assert.ok(source.includes("AND (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')<=amount_minor"));
  assert.ok(source.includes("processedTotal>Number(savedPayment?.amount_minor||clientPayment.amount_minor)"));
  assert.ok(source.includes("client_refund_over_refunded"));
  assert.ok(source.includes("processed_total_minor FROM payments WHERE id=?"));
  assert.ok(source.includes('!["partially_refunded","refunded"].includes(savedPayment.status)'));
  assert.ok(source.includes("client_refund_payment_conflict"));
});

test("Client refund processor supports subsequent partial refunds and verifies payment status CAS", () => {
  assert.ok(source.includes('!["captured","partially_refunded"].includes(providerPayment.status)'));
  assert.ok(source.includes("WHERE id=? AND status IN ('succeeded','partially_refunded','refunded')"));
  assert.ok(source.includes("UPDATE payments SET status=CASE WHEN (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')>=amount_minor THEN 'refunded' ELSE 'partially_refunded' END"));
  assert.ok(source.includes("processed_total_minor FROM payments WHERE id=?"));
  assert.ok(source.includes('!["partially_refunded","refunded"].includes(savedPayment.status)'));
  assert.ok(source.includes("processedTotal>Number(savedPayment?.amount_minor||refund.payment_amount_minor)"));
  assert.ok(source.includes("client_refund_payment_conflict"));
});

test("Stale client refund processing can be retried only after ten minutes using the same idempotency key", () => {
  assert.ok(source.includes("const staleProcessingCutoff=new Date(Date.now()-10*60*1000).toISOString()"));
  assert.ok(source.includes("refund.status===\"processing\"&&refund.updated_at&&refund.updated_at<=staleProcessingCutoff"));
  assert.ok(source.includes("status='processing' AND updated_at<=?"));
  assert.ok(source.includes("X-Refund-Idempotency"));
  assert.ok(source.includes('("csa_refund_"+refund.id)'));
});

test("Finance reconciliation explicitly flags stale client refunds", () => {
  assert.ok(source.includes("AS stale_processing FROM client_refund_requests"));
  assert.ok(source.includes("updated_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now','-10 minutes')"));
});

test("Finance reconciliation detects processed client refunds with missing or mismatched source records", () => {
  assert.ok(source.includes("processed_client_refunds_with_integrity_issues:rows[8]"));
  assert.ok(source.includes("r.status='processed' AND (r.provider_refund_id IS NULL"));
  assert.ok(source.includes("r.client_id!=p.user_id"));
  assert.ok(source.includes("r.project_id!=p.project_id"));
  assert.ok(source.includes("r.currency!=p.currency"));
  assert.ok(source.includes("r.amount_minor>p.amount_minor"));
});

test("Finance reconciliation detects duplicate provider refund IDs and payment status drift", () => {
  assert.ok(source.includes("duplicate_client_provider_refund_ids:rows[9]"));
  assert.ok(source.includes("GROUP BY provider_refund_id HAVING COUNT(*)>1"));
  assert.ok(source.includes("client_payment_refund_status_mismatches:rows[10]"));
  assert.ok(source.includes("expected_payment_status"));
  assert.ok(source.includes("FROM payments p LEFT JOIN client_refund_requests r ON r.payment_id=p.id WHERE p.payment_type IN ('client_advance','client_balance')"));
  assert.ok(source.includes("HAVING payment_status!=expected_payment_status"));
  assert.ok(source.includes('read_only:true,note:"This is a read-only reconciliation view.'));
});

test("Finance reconciliation verifies editor deposit refund records against payment and refund ledger", () => {
  assert.ok(source.includes("editor_deposit_refund_ledger_mismatches:rows[11]"));
  assert.ok(source.includes("r.status='processed' AND (p.status!='refunded' OR refund_ledger_rows!=1"));
  assert.ok(source.includes("r.editor_id!=p.user_id"));
  assert.ok(source.includes("r.project_id!=p.project_id"));
  assert.ok(source.includes("refund_ledger_rows>1"));
});

test("Editor deposit refund webhook and reconciliation reject a release ledger coexisting with a refund", () => {
  assert.ok(source.includes("AS release_records FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_refunded'"));
  assert.ok(source.includes("Number(ledger.release_records)!==0"));
  assert.ok(source.includes("AS release_ledger_rows FROM payments p JOIN editor_deposit_refunds r"));
  assert.ok(source.includes("refund_ledger_rows>0 AND release_ledger_rows>0"));
  assert.ok(source.includes("refund_ledger_rows!=1 OR refund_ledger_amount_minor!=p.amount_minor OR release_ledger_rows!=0"));
});

test("Finance reconciliation identifies duplicate deposit ledger entries and client over-refunds", () => {
  assert.ok(source.includes("duplicate_deposit_ledger_entries:rows[12]"));
  assert.ok(source.includes("SUM(CASE WHEN entry_type='deposit_refunded' THEN 1 ELSE 0 END)>1"));
  assert.ok(source.includes("client_over_refunded_payments:rows[13]"));
  assert.ok(source.includes("HAVING processed_total_minor>p.amount_minor"));
});

test("Finance reconciliation detects client refund webhook events attached to another payment", () => {
  assert.ok(source.includes("client_refund_webhook_payment_mismatches:rows[14]"));
  assert.ok(source.includes("JOIN payment_webhook_events e ON json_extract(e.payload_json,'$.refund_id')=r.provider_refund_id"));
  assert.ok(source.includes("e.event_type LIKE 'refund.%' AND e.payment_id!=r.payment_id"));
});

test("Finance reconciliation detects editor deposit refund webhook payment identity mismatches", () => {
  assert.ok(source.includes("editor_refund_webhook_payment_mismatches:rows[15]"));
  assert.ok(source.includes("FROM editor_deposit_refunds r JOIN payment_webhook_events e"));
  assert.ok(source.includes("e.payment_id!=r.payment_id ORDER BY e.processed_at DESC LIMIT 100"));
});

test("Client quote decisions are compare-and-set and cannot race accept versus reject", () => {
  const start = source.indexOf('const qd=p.match(/^\\/v1\\/client\\/quotes\\/');
  const end = source.indexOf("// Client quote checkout:", start);
  const handler = source.slice(start, end);
  assert.ok(handler.includes("WHERE id=? AND client_id=? AND status='sent'"));
  assert.ok(handler.includes("valid_until>strftime('%Y-%m-%dT%H:%M:%fZ','now')"));
  assert.ok(handler.includes("Number(decided.meta?.changes||0)!==1"));
  assert.ok(handler.includes("quote_decision_conflict"));
  assert.ok(handler.includes("client_quote_decision_audit_failed"));
  assert.ok(handler.includes("quote_expiry_audit_conflict"));
  assert.ok(!handler.includes("env.DB.batch(["));
});

test("Client and Editor checkout handle concurrent idempotency reservation conflicts without duplicate provider orders", () => {
  const clientStart = source.indexOf('const idem="client-quote:"');
  const editorStart = source.indexOf('const idem="editor-deposit:"');
  const clientHandler = source.slice(clientStart, source.indexOf('if(m==="POST"&&p==="/v1/client/payments/razorpay/verify")', clientStart));
  const editorHandler = source.slice(editorStart, source.indexOf('if(m==="POST"&&p==="/v1/payments/razorpay/verify")', editorStart));
  for (const handler of [clientHandler, editorHandler]) {
    assert.ok(handler.includes('if(!String(e.message||"").includes("UNIQUE"))throw e'));
    assert.ok(handler.includes('WHERE idempotency_key=?'));
    assert.ok(handler.includes('payment_order_reservation_conflict'));
    assert.ok(handler.includes('Number(raced.amount_minor)'));
  }
  assert.ok(clientHandler.includes('raced.provider_order_id'));
  assert.ok(editorHandler.includes('raced.provider_order_id'));
  assert.ok(clientHandler.includes('const reservation=await env.DB.prepare("INSERT INTO payments'));
  assert.ok(editorHandler.includes('try{await env.DB.prepare("INSERT INTO payments'));
  assert.ok(!editorHandler.includes('try{env.DB.prepare("INSERT INTO payments'));
});

test("Razorpay editor deposit verification always reads back exact ledger rows on retries", () => {
  const start = source.indexOf('if(m==="POST"&&p==="/v1/payments/razorpay/verify"){');
  const end = source.indexOf('if(m==="POST"&&p==="/v1/webhooks/razorpay"){', start);
  const handler = source.slice(start, end);
  assert.ok(handler.includes('SELECT entry_type,editor_id,project_id,offer_id,amount_minor,currency FROM deposit_ledger WHERE payment_id=?'));
  assert.ok(handler.includes('ledgerRows?.results?.length!==2'));
  assert.ok(handler.includes('exactLedger("deposit_received")'));
  assert.ok(handler.includes('exactLedger("deposit_locked")'));
  assert.ok(handler.includes('deposit_ledger_readback_conflict'));
});

test("Client quote payment reservation rechecks accepted status and expiry using database time", () => {
  const start = source.indexOf('const idem="client-quote:"');
  const end = source.indexOf('if(m==="POST"&&p==="/v1/client/payments/razorpay/verify")', start);
  const handler = source.slice(start, end);
  assert.ok(handler.includes("INSERT INTO payments"));
  assert.ok(handler.includes("SELECT ?,?,?,NULL,?,?,?,'razorpay',NULL,?,'created',? WHERE EXISTS(SELECT 1 FROM client_quotes"));
  assert.ok(handler.includes("status='accepted' AND (valid_until IS NULL OR valid_until>strftime('%Y-%m-%dT%H:%M:%fZ','now'))"));
  assert.ok(handler.includes("quote_not_payable"));
  assert.ok(handler.includes("Number(reservation.meta?.changes||0)!==1"));
});

test("Razorpay client checkout awaits payment reservation before creating a provider order", () => {
  const start = source.indexOf('const idem="client-quote:"');
  const end = source.indexOf('if(m==="POST"&&p==="/v1/client/payments/razorpay/verify")', start);
  const handler = source.slice(start, end);
  const reservation = handler.indexOf('const paymentId=uid("pay");');
  const providerOrder = handler.indexOf('let orderRes;try{orderRes=await fetch("https://api.razorpay.com/v1/orders"');
  assert.ok(reservation >= 0 && providerOrder > reservation);
  assert.ok(handler.slice(reservation, providerOrder).includes('const reservation=await env.DB.prepare("INSERT INTO payments'));
  assert.ok(!handler.slice(reservation, providerOrder).includes('try{env.DB.prepare("INSERT INTO payments'));
});

test("Razorpay client checkout blocks new orders when existing quote payments exceed total", () => {
  assert.ok(source.includes('if(paid>Number(quote.total_amount_minor))'));
  assert.ok(source.includes('Finance reconciliation is required before another checkout.'));
  assert.ok(source.includes('quote_payment_overpayment'));
});

test("Razorpay client payment verification rejects aggregate overpayment before updating quote summary", () => {
  assert.ok(source.includes('if(Number(paidRow?.paid||0)>Number(quote.total_amount_minor))'));
  assert.ok(source.includes('quote_payment_overpayment'));
  assert.ok(source.includes('Captured client payments exceed the quotation total. Finance reconciliation is required.'));
});

test("Razorpay client capture verifies quote ownership and rejects aggregate overpayment", () => {
  assert.ok(source.includes("quote.client_id!==record.user_id"));
  assert.ok(source.includes('webhook_quote_client_mismatch'));
  assert.ok(source.includes("Number(paid?.total||0)>Number(quote.total_amount_minor)"));
  assert.ok(source.includes('webhook_quote_overpayment'));
});

test("Razorpay deposit capture verifies exactly one matching received and locked ledger entry", () => {
  assert.ok(source.includes('SELECT editor_id,project_id,offer_id,entry_type,amount_minor,currency FROM deposit_ledger WHERE payment_id=?'));
  assert.ok(source.includes('exactEntry("deposit_received")'));
  assert.ok(source.includes('exactEntry("deposit_locked")'));
  assert.ok(source.includes('entries.length!==2'));
});

test("Delayed capture webhooks cannot revert refunded payment states", () => {
  assert.ok(source.includes("UPDATE payments SET provider_payment_id=?,status='succeeded',verified_at=COALESCE(verified_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed') AND (provider_payment_id IS NULL OR provider_payment_id=?)"));
  assert.ok(source.includes("WHERE id=? AND status IN ('created','pending','failed')"));
});

test("Editor deposit verification and captured webhooks cannot resurrect refunded payments", () => {
  assert.ok(source.includes("UPDATE payments SET provider_payment_id=?,status='succeeded',verified_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed') AND (provider_payment_id IS NULL OR provider_payment_id=?)"));
  assert.ok(source.includes("UPDATE payments SET provider_payment_id=?,status='succeeded',verified_at=COALESCE(verified_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed') AND (provider_payment_id IS NULL OR provider_payment_id=?)"));
});

test("Razorpay payment.failed webhooks validate exact amount currency and failed status before changing payment state", () => {
  assert.ok(source.includes('if(!entity.id||entity.status!=="failed"||entity.amount!==record.amount_minor||String(entity.currency||"").toUpperCase()!==String(record.currency||"").toUpperCase()||(record.provider_payment_id&&record.provider_payment_id!==entity.id))'));
  assert.ok(source.includes("UPDATE payments SET status='failed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed')"));
  assert.ok(source.includes('webhook_payment_failure_mismatch'));
});

test("payment.failed webhooks cannot downgrade captured or refunded payment states", () => {
  assert.ok(source.includes("UPDATE payments SET status='failed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed')"));
  assert.ok(!source.includes("UPDATE payments SET status='failed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status!='succeeded'"));
});

test("Exact duplicate payment capture webhooks can recover interrupted settlement without accepting payload conflicts", () => {
  assert.ok(source.includes("amount:entity.amount??null,currency:entity.currency??null,status:entity.status??null"));

  assert.ok(source.includes("const priorEvent=await env.DB.prepare(\"SELECT event_type,payment_id,payload_json FROM payment_webhook_events WHERE event_id=? AND provider='razorpay'\")"));
  assert.ok(source.includes("priorEvent.payment_id!==record.id"));
  assert.ok(source.includes("priorEvent.payload_json!==eventPayload"));
  assert.ok(source.includes("Webhook event ID conflicts with a different persisted payment payload."));
  assert.ok(source.includes("Re-run exact duplicate events so an interrupted capture can complete"));
});

test("Finance refund webhook reconciliation orders by the payment webhook schema timestamp", () => {
  assert.ok(source.includes("ORDER BY e.processed_at DESC LIMIT 100"));
  assert.ok(source.includes("e.processed_at AS created_at,json_extract(e.payload_json,'$.refund_id')"));
  assert.ok(!source.includes("ORDER BY e.created_at DESC LIMIT 100"));
});

test("Finance reconciliation surfaces unmatched Razorpay refund webhook events", () => {
  assert.ok(source.includes("unmatched_refund_webhook_events:rows[16]"));
  assert.ok(source.includes("NOT EXISTS(SELECT 1 FROM client_refund_requests c WHERE c.provider_refund_id=json_extract(e.payload_json,'$.refund_id'))"));
  assert.ok(source.includes("NOT EXISTS(SELECT 1 FROM editor_deposit_refunds d WHERE d.provider_refund_id=json_extract(e.payload_json,'$.refund_id'))"));
});

test("Finance reconciliation detects provider refund IDs reused across client and editor refund records", () => {
  assert.ok(source.includes("cross_type_duplicate_provider_refund_ids:rows[17]"));
  assert.ok(source.includes("JOIN editor_deposit_refunds d ON d.provider_refund_id=c.provider_refund_id"));
  assert.ok(source.includes("COUNT(DISTINCT c.id) AS client_refund_records"));
  assert.ok(source.includes("COUNT(DISTINCT d.id) AS editor_refund_records"));
});

test("Finance reconciliation detects a Razorpay refund webhook ID reused across different payments", () => {
  assert.ok(source.includes("refund_webhook_ids_reused_across_payments:rows[18]"));
  assert.ok(source.includes("COUNT(DISTINCT e.payment_id) AS payment_records"));
  assert.ok(source.includes("HAVING COUNT(DISTINCT e.payment_id)>1"));
  assert.ok(source.includes("GROUP BY json_extract(e.payload_json,'$.refund_id')"));
});

test("Finance reconciliation verifies paid editor payouts against exactly one matching payment", () => {
  assert.ok(source.includes("paid_editor_payout_payment_mismatches:rows[19]"));
  assert.ok(source.includes("COUNT(pay.id)!=1"));
  assert.ok(source.includes("MAX(pay.amount_minor)!=ep.amount_minor"));
  assert.ok(source.includes("MAX(pay.currency)!=ep.currency"));
  assert.ok(source.includes("MAX(pay.user_id)!=ep.editor_id"));
  assert.ok(source.includes("MAX(pay.project_id)!=ep.project_id"));
});

test("Finance reconciliation flags incomplete editor payout approval and paid metadata", () => {
  assert.ok(source.includes("editor_payout_workflow_metadata_issues:rows[20]"));
  assert.ok(source.includes("ep.approved_by IS NULL OR ep.approved_at IS NULL"));
  assert.ok(source.includes("ep.paid_by IS NULL OR ep.paid_at IS NULL OR ep.payment_reference IS NULL"));
});

test("Finance reconciliation detects duplicate editor payout payment records for one offer", () => {
  assert.ok(source.includes("duplicate_editor_payout_payment_records:rows[21]"));
  assert.ok(source.includes("GROUP BY offer_id HAVING COUNT(*)>1"));
});

test("Finance reconciliation detects reused normalized editor payout bank references", () => {
  assert.ok(source.includes("duplicate_editor_payout_bank_references:rows[22]"));
  assert.ok(source.includes("LOWER(TRIM(payment_reference))"));
  assert.ok(source.includes("GROUP BY LOWER(TRIM(payment_reference)) HAVING COUNT(*)>1"));
});

test("Finance reconciliation detects reused manual bank transfer references across payment records", () => {
  assert.ok(source.includes("reused_manual_bank_transfer_references:rows[23]"));
  assert.ok(source.includes("provider='manual_bank_transfer'"));
  assert.ok(source.includes("GROUP BY LOWER(TRIM(provider_payment_id)) HAVING COUNT(*)>1"));
});

test("Editor payout settlement rechecks normalized bank-reference uniqueness inside the atomic state claim", () => {
  assert.ok(source.includes("other.id<>editor_payouts.id AND other.status='paid' AND LOWER(TRIM(other.payment_reference))=LOWER(TRIM(?))"));
  assert.ok(source.includes("LOWER(TRIM(existing.provider_payment_id))=LOWER(TRIM(?)) OR existing.idempotency_key='editor-payout:'||editor_payouts.id"));
});

test("Editor payout payment insertion is idempotency-key guarded in the settlement batch", () => {
  assert.ok(source.includes("existing.idempotency_key='editor-payout:'||editor_payouts.id"));
  assert.ok(source.includes("WHERE id=? AND status='paid' AND payment_reference=? AND NOT EXISTS"));
});

test("Editor payout settlement normalizes provider references for duplicate detection and idempotent retries", () => {
  assert.ok(source.includes("LOWER(TRIM(provider_payment_id))=LOWER(TRIM(?))"));
  assert.ok(source.includes("String(payout.payment_reference||\"\").trim().toLowerCase()===paymentReference.trim().toLowerCase()"));
  assert.ok(source.includes("LOWER(TRIM(existing.provider_payment_id))=LOWER(TRIM(?))"));
});

test("Legacy editor payout mark-paid route is disabled unless it uses verified payment-ledger settlement", () => {
  assert.ok(source.includes("legacy_payout_settlement_disabled"));
  assert.ok(source.includes("This legacy mark-paid route is disabled because it does not create and verify the matching payment ledger record."));
  assert.ok(source.includes('const payoutAction=p.match(/^\\/v1\\/admin\\/finance\\/editor-payouts\\/([\\w-]+)\\/(approve|mark-paid)$/)'));
});

test("Paid editor payout retries require exactly one fully matching payment ledger row", () => {
  assert.ok(source.includes('const existingPayments=await env.DB.prepare("SELECT id,user_id,project_id,offer_id,payment_type,amount_minor,currency,provider,provider_payment_id,idempotency_key,status FROM payments WHERE idempotency_key=? OR LOWER(TRIM(provider_payment_id))=LOWER(TRIM(?))")'));
  assert.ok(source.includes("matches.length===1?matches[0]:null"));
  assert.ok(source.includes('payment.idempotency_key!=="editor-payout:"+payoutId'));
  assert.ok(source.includes('payment.status!=="succeeded"'));
  assert.ok(source.includes("payout_ledger_reconciliation_required"));
});

test("New editor payout settlement verifies the persisted payment ledger before success or audit logging", () => {
  assert.ok(source.includes("const paymentRows=await env.DB.prepare"));
  assert.ok(source.includes("paymentMatches.length===1?paymentMatches[0]:null"));
  assert.ok(source.includes("payout_ledger_readback_failed"));
  assert.ok(source.includes("payment_id:payment.id,amount_minor:payout.amount_minor"));
});


test("Manual Editor deposit refund settlement verifies exact refund, payment and single ledger readback before audit success", () => {
  const start = source.indexOf('if(actor.action==="record_editor_deposit_settlement")');
  const end = source.indexOf('if(actor.action==="create_editor_payout")', start);
  const block = source.slice(start, end);
  assert.ok(block.includes("editor_deposit_settlement_readback_failed"));
  assert.ok(block.includes("results?.[1]?.meta?.changes"));
  assert.ok(block.includes("dl.entry_type='deposit_received' AND dl.editor_id=editor_deposit_refunds.editor_id"));
  assert.ok(block.includes("dl.amount_minor=editor_deposit_refunds.amount_minor AND dl.currency=editor_deposit_refunds.currency)=1"));
  assert.ok(block.includes("dl.entry_type IN ('deposit_released','deposit_refunded')"));
  assert.ok(block.includes("results?.[2]?.meta?.changes"));
  assert.ok(block.includes("Number(refundLedger.records)!==1"));
  assert.ok(block.includes("const verifyExistingSettlement=async()=>"));
  assert.ok(block.includes("return await verifyExistingSettlement()"));
  assert.ok(block.includes("Number(ledger.release_records)===0"));
  assert.ok(block.includes("providerIdConflicts"));
  assert.ok(block.includes("Number(providerIdConflicts?.conflicts||0)===0"));
  assert.ok(block.includes("FROM client_refund_requests WHERE provider_refund_id=?"));
  assert.ok(block.includes("Number(refundLedger.release_records)!==0"));
  assert.ok(block.includes('payment?.status!=="refunded"'));
  assert.ok(block.indexOf("editor_deposit_settlement_readback_failed") < block.indexOf('await log(env,null,"editor_deposit_refund_processed_manual"'));
});

test("Client refund processing serializes requests per payment and enforces remaining refundable balance", () => {
  const start = source.indexOf("const lock=await env.DB.prepare(\"UPDATE client_refund_requests SET status='processing'");
  assert.ok(start >= 0, "client refund processing lock must exist");
  const lock = source.slice(start, start + 1900);
  assert.ok(lock.includes("other.payment_id=client_refund_requests.payment_id AND other.id<>client_refund_requests.id AND other.status IN ('processing','unknown')"));
  assert.ok(lock.includes("amount_minor <= (SELECT p.amount_minor-COALESCE((SELECT SUM(x.amount_minor) FROM client_refund_requests x WHERE x.payment_id=p.id AND x.status='processed' AND x.id<>client_refund_requests.id),0) FROM payments p WHERE p.id=client_refund_requests.payment_id)"));
});

test("Client refund processing blocks other requests with uncertain provider outcomes", () => {
  const start = source.indexOf("const lock=await env.DB.prepare(\"UPDATE client_refund_requests SET status='processing'");
  assert.ok(start >= 0);
  const lock = source.slice(start, start + 1900);
  assert.ok(lock.includes("other.payment_id=client_refund_requests.payment_id AND other.id<>client_refund_requests.id AND other.status IN ('processing','unknown')"));
  assert.ok(lock.includes("amount_minor <= (SELECT p.amount_minor-COALESCE((SELECT SUM(x.amount_minor) FROM client_refund_requests x WHERE x.payment_id=p.id AND x.status='processed' AND x.id<>client_refund_requests.id),0) FROM payments p WHERE p.id=client_refund_requests.payment_id)"));
});

test("Mismatched provider refund responses cannot overwrite another refund's provider identity", () => {
  const editorMismatch = source.slice(source.indexOf('const providerMatches=payload.payment_id===payment.provider_payment_id'), source.indexOf('const refundStatus=', source.indexOf('const providerMatches=payload.payment_id===payment.provider_payment_id')));
  assert.ok(editorMismatch.includes("FROM editor_deposit_refunds other WHERE other.provider_refund_id=?"));
  assert.ok(editorMismatch.includes("FROM client_refund_requests other WHERE other.provider_refund_id=?"));
  const clientMismatch = source.slice(source.indexOf('if(payload.payment_id!==refund.provider_payment_id'), source.indexOf('const next=payload.status===', source.indexOf('if(payload.payment_id!==refund.provider_payment_id')));
  assert.ok(clientMismatch.includes("FROM client_refund_requests other WHERE other.provider_refund_id=?"));
  assert.ok(clientMismatch.includes("FROM editor_deposit_refunds other WHERE other.provider_refund_id=?"));
  assert.ok(clientMismatch.includes("WHERE id=? AND status='processing' AND (provider_refund_id IS NULL OR provider_refund_id=?)"));
  assert.ok(clientMismatch.includes("refund.id,payload.id,payload.id,payload.id"));
});

test("All client and editor refund write paths reject provider refund IDs already used by another refund", () => {
  const editorSettlementStart = source.indexOf('if(actor.action==="record_editor_deposit_settlement")');
  const editorSettlementEnd = source.indexOf('if(actor.action==="create_editor_payout")', editorSettlementStart);
  const editorSettlement = source.slice(editorSettlementStart, editorSettlementEnd);
  assert.ok(editorSettlement.includes("FROM editor_deposit_refunds other WHERE other.provider_refund_id=?"));
  assert.ok(editorSettlement.includes("FROM client_refund_requests other WHERE other.provider_refund_id=?"));
  assert.ok(source.includes("FROM editor_deposit_refunds other WHERE other.provider_refund_id=? AND other.id<>editor_deposit_refunds.id"));
  assert.ok(source.includes("FROM client_refund_requests other WHERE other.provider_refund_id=? AND other.id<>client_refund_requests.id"));
  assert.ok(source.includes("FROM editor_deposit_refunds other WHERE other.provider_refund_id=? AND other.id<>editor_deposit_refunds.id"));
});

test("Client refund provider API response requires matching persisted identity, amount and currency", () => {
  const start = source.indexOf('const next=payload.status==="processed"?');
  const end = source.indexOf('if(finalStatus==="processed")', start);
  const block = source.slice(start, end);
  assert.ok(block.includes("(provider_refund_id IS NULL OR provider_refund_id=?)"));
  assert.ok(block.includes("SELECT status,provider_refund_id,amount_minor,currency FROM client_refund_requests"));
  assert.ok(block.includes("finalRefund.provider_refund_id!==payload.id"));
  assert.ok(block.includes("Number(finalRefund.amount_minor)!==Number(refund.amount_minor)"));
  assert.ok(block.includes("client_refund_persistence_conflict"));
});

test("Client refund provider IDs are unique across requests and editor deposit refunds on settlement and webhook paths", () => {
  const settlementStart = source.indexOf('if(actor.action==="record_client_refund_settlement")');
  const settlementEnd = source.indexOf('if(actor.action==="record_editor_payout_paid")', settlementStart);
  const settlement = source.slice(settlementStart, settlementEnd);
  assert.ok(settlement.includes("other.provider_refund_id=? AND other.id<>client_refund_requests.id"));
  assert.ok(settlement.includes("FROM editor_deposit_refunds other"));
  const webhookStart = source.indexOf('const responseJson=JSON.stringify({event,refund_id:refundEntity.id');
  const webhookEnd = source.indexOf('const persistedRefund=await env.DB.prepare("SELECT provider_refund_id,status,amount_minor,currency FROM client_refund_requests', webhookStart);
  const webhook = source.slice(webhookStart, webhookEnd);
  assert.ok(webhook.includes("FROM client_refund_requests other WHERE other.provider_refund_id=?"));
  assert.ok(webhook.includes("FROM editor_deposit_refunds other WHERE other.provider_refund_id=?"));
});

test("Manual client refund settlement verifies persisted refund identity and exact payment aggregate before audit success", () => {
  const start = source.indexOf('if(actor.action==="record_client_refund_settlement")');
  const end = source.indexOf('if(actor.action==="record_editor_payout_paid")', start);
  const block = source.slice(start, end);
  assert.ok(block.includes("refund_settlement_readback_failed"));
  assert.ok(block.includes("savedRefund.provider_refund_id!==providerRefundId"));
  assert.ok(block.includes("Number(totals?.total||0)>Number(current.payment_amount_minor)"));
  assert.ok(block.includes("payment?.status!==expectedPaymentStatus"));
  assert.ok(block.includes("current.client_id!==current.payment_user_id||current.project_id!==current.payment_project_id"));
  assert.ok(block.includes("current.currency||\"\").toUpperCase()!==String(current.payment_currency||\"\").toUpperCase()"));
  assert.ok(block.includes("p.user_id=client_refund_requests.client_id AND p.project_id=client_refund_requests.project_id AND UPPER(p.currency)=UPPER(client_refund_requests.currency)"));
  assert.ok(block.includes("const verifyExistingSettlement=async()=>"));
  assert.ok(block.includes("return await verifyExistingSettlement()"));
  assert.ok(block.includes("Number(providerIdConflicts?.conflicts||0)===0"));
  assert.ok(block.includes("FROM editor_deposit_refunds WHERE provider_refund_id=?"));
  assert.ok(block.indexOf("refund_settlement_readback_failed") < block.indexOf('await log(env,null,"client_refund_processed"'));
});

test("Client refunds and editor payout settlement mutually exclude concurrent processing", () => {
  const payoutStart = source.indexOf('if(actor.action==="record_editor_payout_paid")');
  const refundStart = source.indexOf("const lock=await env.DB.prepare(\"UPDATE client_refund_requests SET status='processing'");
  assert.ok(payoutStart >= 0 && refundStart > payoutStart, "payout and client refund handlers must exist");
  const payoutRoute = source.slice(payoutStart, source.indexOf('if(actor.action==="review_client_refund")', payoutStart));
  const refundLock = source.slice(refundStart, refundStart + 1300);
  assert.ok(payoutRoute.includes("AND NOT EXISTS(SELECT 1 FROM client_refund_requests cr JOIN payments cp ON cp.id=cr.payment_id WHERE cp.project_id=editor_payouts.project_id AND cp.payment_type IN ('client_advance','client_balance') AND cr.status IN ('requested','under_review','approved','processing','unknown'))"));
  assert.ok(refundLock.includes("AND NOT EXISTS(SELECT 1 FROM editor_payouts ep JOIN project_offers eo ON eo.id=ep.offer_id WHERE eo.project_id=(SELECT project_id FROM payments WHERE id=client_refund_requests.payment_id) AND ep.status='paid')"));
});
