const H={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow, noarchive"};
const out=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:H});
const bad=(message,status=400,code="bad_request")=>out({ok:false,error:{code,message}},status);
const uid=(p)=>p+"_"+crypto.randomUUID().replaceAll("-","");
const txt=(v,n=2000)=>typeof v==="string"?v.trim().slice(0,n):"";
const amt=(v)=>Number.isSafeInteger(v)&&v>=0?v:null;
function safeHttpUrl(value,max=500){
 const raw=txt(value,max);if(!raw)return "";
 try{const u=new URL(raw);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.toString():"";}catch{return "";}
}
function decode(s){s=s.replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(atob(s+"=".repeat((4-s.length%4)%4)));}
async function claims(req,env){
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,""),p=token.split(".");
 if(p.length!==3||!env.AUTH_JWKS_URL||!env.AUTH_ISSUER||!env.AUTH_AUDIENCE)throw Error("Identity provider is not configured or token is missing.");
 const h=decode(p[0]),c=decode(p[1]);if(h.alg!=="RS256"||!h.kid)throw Error("Unsupported identity token.");
 const jr=await fetch(env.AUTH_JWKS_URL);if(!jr.ok)throw Error("Identity provider unavailable.");
 const jwk=(await jr.json()).keys?.find(k=>k.kid===h.kid&&k.kty==="RSA");if(!jwk)throw Error("Identity signing key not found.");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 const sig=Uint8Array.from(atob(p[2].replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-p[2].length%4)%4)),x=>x.charCodeAt(0));
 if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,sig,new TextEncoder().encode(p[0]+"."+p[1])))throw Error("Invalid token signature.");
 const now=Math.floor(Date.now()/1000);
 if(c.iss!==env.AUTH_ISSUER||!(c.aud===env.AUTH_AUDIENCE||(Array.isArray(c.aud)&&c.aud.includes(env.AUTH_AUDIENCE)))||!Number.isFinite(c.exp)||!Number.isFinite(c.iat)||c.exp<=now||c.iat>now+60||c.email_verified!==true||typeof c.sub!=="string"||!c.sub||typeof c.email!=="string"||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email))throw Error("Token claims or verified email are invalid.");
 return c;
}
const GLOBAL_ROLE_PERMISSIONS={
 super_admin:["projects.manage","content.manage","finance.read","finance.refunds","finance.payouts","support.manage"],
 project_admin:["projects.manage"],
 editor_admin:["content.manage"],
 finance_admin:["finance.read"],
 support_admin:["support.manage"]
};
function adminPermissionFor(req){
 const p=new URL(req.url).pathname.replace(/\/+$/,""),m=req.method;
 if(/^\/v1\/files\/[\w-]+$/.test(p))return null;
 if(m==="GET"&&["/v1/admin/submissions/pending","/v1/admin/offers/ready"].includes(p))return "projects.manage";
 if(m==="GET"&&p==="/v1/admin/tenders")return "projects.manage";
 if(m==="GET"&&p==="/v1/admin/pricing-policy")return "__deny__";
 if(m==="GET"&&p==="/v1/admin/tenders/bids")return "projects.manage";
 if(m==="POST"&&/^\/v1\/admin\/quotes\/[\w-]+\/send$/.test(p))return "projects.manage";
 if(m==="POST"&&(/^\/v1\/admin\/projects\/[\w-]+\/tender$/.test(p)||/^\/v1\/admin\/tenders\/[\w-]+\/(publish|close|award|quote)$/.test(p)))return "projects.manage";
 if(m==="POST"&&p==="/v1/admin/pricing-policy")return "__deny__";
 if(m==="GET"&&p==="/v1/client/quotes")return null;
 if(m==="POST"&&/^\/v1\/client\/quotes\/[\w-]+\/(decision|checkout)$/.test(p))return null;
 if(m==="POST"&&p==="/v1/client/payments/razorpay/verify")return null;
 if(m==="GET"&&p==="/v1/editor/tenders")return null;
 if(m==="POST"&&/^\/v1\/editor\/tenders\/[\w-]+\/bids$/.test(p))return null;
 if(m==="GET"&&p==="/v1/admin/projects")return ["projects.manage","content.manage"];
 if(m==="GET"&&p==="/v1/admin/departments")return ["projects.manage","content.manage","finance.read","support.manage"];
 if(m==="POST"&&(/^\/v1\/admin\/submissions\/[\w-]+\/review$/.test(p)||/^\/v1\/admin\/projects\/[\w-]+\/offers$/.test(p)||/^\/v1\/admin\/offers\/[\w-]+\/assign$/.test(p)))return "projects.manage";
 if(m==="POST"&&p.startsWith("/v1/admin/assignments/")&&p.endsWith("/legacy-sync"))return "projects.manage";
 if(m==="GET"&&p==="/v1/admin/deposits/refunds/eligible")return "finance.read";
 if(m==="GET"&&p==="/v1/notifications")return ["projects.manage","content.manage","finance.read","support.manage"];
 if(m==="POST"&&/^\/v1\/notifications\/[\w-]+\/read$/.test(p))return ["projects.manage","content.manage","finance.read","support.manage"];
 if((m==="GET"||m==="PUT")&&p==="/v1/notifications/preferences")return ["projects.manage","content.manage","finance.read","support.manage"];
 if(m==="POST"&&p==="/v1/admin/notifications")return "support.manage";
 if(m==="GET"&&p==="/v1/admin/client-refunds")return "finance.read";
 if(m==="GET"&&/^\/v1\/admin\/client-refunds\/[\w-]+$/.test(p))return "finance.read";
 if(m==="PATCH"&&/^\/v1\/admin\/client-refunds\/[\w-]+$/.test(p))return "finance.refunds";
 if(m==="POST"&&/^\/v1\/admin\/client-refunds\/[\w-]+\/process$/.test(p))return "finance.refunds";
 if(m==="POST"&&/^\/v1\/admin\/deposits\/[\w-]+\/refund$/.test(p))return "finance.refunds";
 if((m==="GET"&&p==="/v1/admin/agreements")||(m==="POST"&&(p==="/v1/admin/agreements"||/^\/v1\/admin\/agreements\/[\w-]+\/activate$/.test(p))))return "content.manage";
 if(m==="GET"&&p==="/v1/admin/editors/pending")return "content.manage";
 if(m==="GET"&&p==="/v1/admin/editors/verified")return ["projects.manage","content.manage"];
 if((m==="GET"&&(/^\/v1\/admin\/editors\/kyc\/pending$/.test(p)||/^\/v1\/admin\/editors\/[\w-]+\/kyc-preview$/.test(p)))||(m==="POST"&&/^\/v1\/admin\/editors\/[\w-]+\/(verify|credentials|kyc-review)$/.test(p)))return "content.manage";
 if(m==="GET"&&(p==="/v1/admin/editor-portfolio-videos"||/^\/v1\/admin\/editor-portfolio-videos\/[\w-]+\/preview$/.test(p)))return "content.manage";
 if(m==="GET"&&p==="/v1/client/editor-portfolio-videos")return null;
 if(m==="GET"&&/^\/v1\/client\/editor-portfolio-videos\/[\w-]+\/stream$/.test(p))return null;
 if(m==="POST"&&/^\/v1\/admin\/editor-portfolio-videos\/[\w-]+\/review$/.test(p))return "content.manage";
 if(m==="GET"&&p==="/v1/admin/overview")return ["projects.manage","content.manage","finance.read","support.manage"];
 if(m==="GET"&&(/^\/v1\/admin\/multipart-uploads$/.test(p)||/^\/v1\/admin\/multipart-cleanup-runs$/.test(p)||/^\/v1\/admin\/multipart-uploads\/[\w-]+\/(inspect|incidents)$/.test(p)))return "support.manage";
 if(m==="POST"&&/^\/v1\/admin\/multipart-uploads\/[\w-]+\/incidents$/.test(p))return "support.manage";

 if(m==="GET"&&["/v1/admin/finance/overview","/v1/admin/finance/client-balances","/v1/admin/finance/refund-summary","/v1/admin/finance/refund-dashboard","/v1/admin/finance/reconciliation","/v1/admin/finance/editor-payouts"].includes(p))return "finance.read";
 if(m==="POST"&&p==="/v1/admin/finance/editor-payouts")return "finance.payouts";
 if(m==="POST"&&/^\/v1\/admin\/finance\/editor-payouts\/[\w-]+\/(approve|mark-paid)$/.test(p))return "finance.payouts";
 if(m==="GET"&&/^\/v1\/client\/refunds\/[\w-]+$/.test(p))return null;
 if(m==="GET"&&p==="/v1/client/balance")return null;
 return "__deny__";
}
function globalAdminCan(u,permission){
 return !!u&&u.role==="admin"&&(GLOBAL_ROLE_PERMISSIONS[u.source_role]||[]).includes(permission);
}
export function canDownloadPrivateFile(actor,file,hasEligibleAssignment=false){
 if(!actor||!file)return false;
 if(actor.role==="admin")return true;
 if(actor.role==="client")return actor.id===file.client_id&&(file.kind!=="submission"||file.qc_status==="approved");
 if(actor.role==="editor")return !!hasEligibleAssignment&&(file.kind==="submission"?file.editor_id===actor.id:file.access_scope==="assigned_editor");
 return false;
}
async function globalEditorDepartmentAllowed(env,actor,editorId){
 if(!actor||actor.role!=="admin"||actor.source_role==="super_admin")return true;
 if(!actor.source_admin_id)return false;
 const scope=await env.DB.prepare("SELECT 1 AS ok FROM editor_profiles e JOIN global_admin_department_access da ON da.department_id=e.department_id AND da.source_admin_id=? JOIN global_departments d ON d.id=e.department_id AND d.status='active' WHERE e.user_id=? LIMIT 1").bind(actor.source_admin_id,editorId).first();
 return !!scope;
}

async function countryFeatureBlock(env,userId,feature){
 const row=await env.DB.prepare("SELECT u.country_code,u.country_verified_at,u.country_verified_by,u.country_evidence_ref,c.commercial_status,c.orders_enabled,c.payment_enabled,c.payout_enabled,(SELECT review_status FROM country_legal_reviews WHERE country_code=u.country_code ORDER BY created_at DESC LIMIT 1) AS legal_review_status FROM users u LEFT JOIN countries c ON c.country_code=u.country_code WHERE u.id=?").bind(userId).first();
 if(!row||!row.country_code||!row.country_verified_at||!row.country_verified_by||!txt(row.country_evidence_ref,1000))return bad("Verified country assignment is required before using this commercial feature.",409,"country_verification_required");
 if(row.commercial_status!=="active"||row.legal_review_status!=="approved")return bad("This country is not commercially active with an approved legal review.",409,"country_not_commercially_active");
 const orders=Number(row.orders_enabled)===1,payments=Number(row.payment_enabled)===1,payouts=Number(row.payout_enabled)===1;
 if(feature==="orders"&&!orders)return bad("Orders are not enabled for this country.",409,"country_orders_disabled");
 if(feature==="payments"&&(!orders||!payments))return bad("Orders and payments are not enabled for this country.",409,"country_payments_disabled");
 if(feature==="payouts"&&(!orders||!payments||!payouts))return bad("Orders, payments and payouts are not enabled for this country.",409,"country_payouts_disabled");
 return null;
}
async function projectCountryFeatureBlock(env,projectId,feature,otherUserId=null){
 const project=await env.DB.prepare("SELECT client_id FROM projects WHERE id=?").bind(projectId).first();
 if(!project)return bad("Project not found.",404,"project_not_found");
 const clientBlock=await countryFeatureBlock(env,project.client_id,feature);if(clientBlock)return clientBlock;
 if(otherUserId&&otherUserId!==project.client_id){const otherBlock=await countryFeatureBlock(env,otherUserId,feature);if(otherBlock)return otherBlock;}
 return null;
}
async function clearExpiredMultipartPartLocks(env,sessionId,now=new Date().toISOString()){
 const results=await env.DB.batch([
  env.DB.prepare("UPDATE multipart_upload_sessions SET active_parts=MAX(0,active_parts-(SELECT COUNT(*) FROM multipart_upload_part_locks WHERE session_id=? AND lease_expires_at<=?)) WHERE id=?").bind(sessionId,now,sessionId),
  env.DB.prepare("DELETE FROM multipart_upload_part_locks WHERE session_id=? AND lease_expires_at<=?").bind(sessionId,now)
 ]);
 return Number(results[1]?.meta?.changes||0);
}
async function user(req,env,roles){
 const authHeader=req.headers.get("Authorization")||"",bearer=authHeader.toLowerCase().startsWith("bearer ")?authHeader.slice(7).trim():"";let u=null;
 try{const c=await claims(req,env);u=await env.DB.prepare("SELECT id,role,account_status,email FROM users WHERE auth_subject=? AND email=? COLLATE NOCASE").bind(c.sub,c.email).first();if(u?.role==="editor")throw Error("Editor Panel access requires CSA-issued User ID and Password.");}
 catch(identityError){if(!bearer)throw identityError;const th=await hmacHex("csa-editor-session-v1",bearer),x=await env.DB.prepare("SELECT u.id,u.role,u.account_status,u.email,e.verification_status,c.must_change_password FROM editor_sessions s JOIN users u ON u.id=s.user_id JOIN editor_profiles e ON e.user_id=u.id JOIN editor_credentials c ON c.user_id=u.id WHERE s.token_hash=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(th).first();if(!x)throw identityError;if(x.role!=="editor"||x.account_status!=="active"||x.verification_status!=="verified")throw Error("Editor account is inactive.");if(x.must_change_password&&!["/v1/editor/password/change","/v1/auth/editor-logout","/v1/auth/editor-logout-all"].includes(new URL(req.url).pathname))throw Error("Change your temporary password before accessing the Editor Panel.");u=x;}
 if(!u||u.account_status!=="active")throw Error("Account is pending or inactive.");if(u.role==="staff")throw Error("Staff API access is disabled until department-scoped staff authorization is configured.");if(!roles.includes(u.role))throw Error("Role is not permitted.");
 if(u.role==="admin"){const a=await env.DB.prepare("SELECT source_role,source_admin_id,finance_access_level FROM global_admin_authorizations WHERE email=? COLLATE NOCASE AND status='active'").bind(u.email).first();if(!a||!GLOBAL_ROLE_PERMISSIONS[a.source_role])throw Error("CSA Super Admin authorization is inactive.");if(a.source_role==="finance_admin"&&a.finance_access_level!=="read")throw Error("Finance read access has not been granted.");const required=adminPermissionFor(req);if(required==="__deny__")throw Error("No Global permission is defined for this admin route.");if(required!==null){const needs=Array.isArray(required)?required:[required];if(!needs.some(permission=>(GLOBAL_ROLE_PERMISSIONS[a.source_role]||[]).includes(permission)))throw Error("Global admin permission denied.");}return {...u,source_role:a.source_role,source_admin_id:a.source_admin_id};}return u;
}
async function hmacHex(secret,message){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const sig=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(message)));return [...sig].map(x=>x.toString(16).padStart(2,"0")).join("");}
function constantTime(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0;}
async function callLegacyAssignmentBridge(env,payload){
 if(env.ENVIRONMENT!=="staging")throw new Error("legacy_bridge_staging_only");
 if(!env.CF_ACCESS_CLIENT_ID||!env.CF_ACCESS_CLIENT_SECRET||!env.CSA_LEGACY_BRIDGE_SECRET)throw new Error("legacy_bridge_credentials_missing");
 const path="/editor-api/internal/legacy-bridge/assignment",body=JSON.stringify(payload),timestamp=String(Math.floor(Date.now()/1000)),nonce=crypto.randomUUID();
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(body)));
 const bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
 const canonical=["CSA-BRIDGE-V1",timestamp,nonce,"POST",path,bodyHash].join("\n");
 const signature=await hmacHex(env.CSA_LEGACY_BRIDGE_SECRET,canonical);
 const response=await fetch("https://editor-api-isolated-staging.creatorsupportamravati.in"+path,{method:"POST",headers:{"content-type":"application/json","CF-Access-Client-Id":env.CF_ACCESS_CLIENT_ID,"CF-Access-Client-Secret":env.CF_ACCESS_CLIENT_SECRET,"x-csa-bridge-timestamp":timestamp,"x-csa-bridge-nonce":nonce,"x-csa-bridge-signature":signature},body});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.ok!==true)throw new Error(String(data.error||("legacy_bridge_http_"+response.status)).slice(0,100));
 return data;
}
async function log(env,actor,action,type,entity,meta={}){
 await env.DB.prepare("INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,metadata_json) VALUES(?,?,?,?,?,?)").bind(uid("log"),actor,action,type,entity,JSON.stringify(meta)).run();
}
async function rateLimit(env,req,scope,limit,windowSeconds=60){
 const ip=req.headers.get("CF-Connecting-IP")||"unknown";
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(scope+"|"+ip));
 const key=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
 const now=Math.floor(Date.now()/1000),windowStart=Math.floor(now/windowSeconds)*windowSeconds;
 const row=await env.DB.prepare("INSERT INTO api_rate_limits(bucket_key,window_start,hits,expires_at) VALUES(?,?,1,?) ON CONFLICT(bucket_key,window_start) DO UPDATE SET hits=hits+1 RETURNING hits").bind(key,windowStart,windowStart+windowSeconds*2).first();
 const hits=Number(row?.hits||0);
 if(hits===1&&Math.floor(now/60)%15===0)await env.DB.prepare("DELETE FROM api_rate_limits WHERE expires_at<?").bind(now-86400).run();
 return {allowed:hits<=limit,retryAfter:Math.max(1,windowStart+windowSeconds-now)};
}
async function handle(req,env){
 const u=new URL(req.url),p=u.pathname.replace(/\/+$/,""),m=req.method;
 // IP-based abuse controls for unauthenticated entry points and expensive upload routes.
 let policy=null;
 if(m==="POST"&&p==="/v1/auth/editor-password")policy={scope:"editor-password-login",limit:8,window:300};
 else if(m==="POST"&&p==="/v1/client/legacy-video-orders/claim")policy={scope:"legacy-order-claim",limit:5,window:300};
 if(m==="POST"&&p==="/v1/auth/google")policy={scope:"google-auth",limit:10,window:60};
 else if(m==="POST"&&p==="/v1/editor/portfolio-videos")policy={scope:"editor-portfolio-upload",limit:6,window:300};
 else if(m==="POST"&&p==="/v1/editor/kyc-document")policy={scope:"editor-kyc-upload",limit:4,window:300};
 else if(m==="POST"&&["/v1/onboarding/editor","/v1/onboarding/client"].includes(p))policy={scope:"onboarding",limit:5,window:60};
 else if(m==="POST"&&p==="/v1/uploads/multipart")policy={scope:"multipart-create",limit:5,window:60};
 else if(m==="PUT"&&/^\/v1\/uploads\/multipart\/[\w-]+\/parts\/\d+$/.test(p))policy={scope:"multipart-part",limit:120,window:300};
 else if(m==="POST"&&/^\/v1\/uploads\/multipart\/[\w-]+\/(complete|abort)$/.test(p))policy={scope:"multipart-finish",limit:10,window:300};
 else if(m==="PUT"&&(p.startsWith("/v1/projects/")&&p.endsWith("/files")||p.startsWith("/v1/assignments/")&&p.endsWith("/submissions")))policy={scope:"media-upload",limit:6,window:300};
 if(policy){
  const rl=await rateLimit(env,req,policy.scope,policy.limit,policy.window);
  if(!rl.allowed)return new Response(JSON.stringify({ok:false,error:{code:"rate_limited",message:"Too many requests. Please wait before trying again."}}),{status:429,headers:{...H,"retry-after":String(rl.retryAfter)}});
 }
 
 if(m==="POST"&&p.startsWith("/internal/regional/")){
  if(env.ENVIRONMENT!=="staging"||(!env.ADMIN_SYNC_HMAC_SECRET&&!env.GLOBAL_API_SYNC_HMAC_SECRET))return bad("Regional data bridge is not configured.",503,"regional_bridge_unavailable");
  const raw=await req.text();if(raw.length>12000)return bad("Regional request is too large.",413,"regional_payload_too_large");
  const ts=req.headers.get("x-csa-sync-timestamp")||"",nonce=req.headers.get("x-csa-sync-nonce")||"",sig=req.headers.get("x-csa-sync-signature")||"",seconds=Number(ts),nowSeconds=Math.floor(Date.now()/1000);
  if(!/^\d{10}$/.test(ts)||Math.abs(nowSeconds-seconds)>60||!/^[a-f0-9-]{20,80}$/i.test(nonce)||!/^[a-f0-9]{64}$/i.test(sig))return bad("Invalid regional bridge authentication headers.",401,"regional_auth_invalid");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join(""),canonical="POST\n"+p+"\n"+ts+"\n"+nonce+"\n"+bodyHash,expected=await hmacHex(env.GLOBAL_API_SYNC_HMAC_SECRET||env.ADMIN_SYNC_HMAC_SECRET,canonical);
  if(!constantTime(expected,sig))return bad("Regional bridge signature is invalid.",401,"regional_signature_invalid");
  try{await env.DB.prepare("INSERT INTO admin_sync_nonces(nonce,expires_at) VALUES(?,?)").bind(nonce,nowSeconds+300).run();}catch{return bad("Regional request nonce was already used.",409,"regional_replay");}
  let b;try{b=JSON.parse(raw)}catch{return bad("Invalid regional request JSON.");}
  const cc=txt(b.country_code,2).toUpperCase(),level=txt(b.access_level,10),permission=txt(b.permission_key,60);
  if(!/^[A-Z]{2}$/.test(cc)||!txt(b.regional_admin_id,100)||!txt(b.assignment_id,100)||!["read","write","manage"].includes(level))return bad("Regional scope or permission is invalid.",400,"regional_scope_invalid");
  const rank={none:0,read:1,write:2,manage:3},has=(need)=>rank[level]>=rank[need];
  const send=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...H,"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  try{
   if(p==="/internal/regional/dashboard"){
    if(permission!=="overview.read"||!has("read"))return bad("Regional overview permission denied.",403,"permission_denied");
    const [clients,editors,projects]=await Promise.all([
     env.DB.prepare("SELECT COUNT(*) AS n FROM v_country_assignment_review WHERE account_role='client' AND verified_country_code=? AND assignment_status='assigned' AND account_status<>'closed'").bind(cc).first(),
     env.DB.prepare("SELECT COUNT(*) AS n FROM v_country_assignment_review WHERE account_role='editor' AND verified_country_code=? AND assignment_status='assigned' AND account_status<>'closed'").bind(cc).first(),
     env.DB.prepare("SELECT COUNT(*) AS n FROM v_project_country_scope WHERE country_code=? AND country_scope_status='assigned'").bind(cc).first()
    ]);
    const statuses=await env.DB.prepare("SELECT project_status AS status,COUNT(*) AS count FROM v_project_country_scope WHERE country_code=? AND country_scope_status='assigned' GROUP BY project_status ORDER BY project_status").bind(cc).all();
    return send({ok:true,summary:{clients:clients?.n||0,editors:editors?.n||0,projects:projects?.n||0,project_statuses:statuses.results||[]}});
   }
   if(p==="/internal/regional/projects"){
    if(permission!=="projects.read"||!has("read"))return bad("Regional projects permission denied.",403,"permission_denied");
    const r=await env.DB.prepare("SELECT p.id,p.public_project_code,p.title,p.category,p.status,p.priority,p.created_at,cp.display_name AS client_name FROM projects p JOIN v_project_country_scope s ON s.project_id=p.id LEFT JOIN client_profiles cp ON cp.user_id=p.client_id WHERE s.country_code=? AND s.country_scope_status='assigned' ORDER BY p.created_at DESC LIMIT 100").bind(cc).all();
    return send({ok:true,country_code:cc,items:r.results||[],count:(r.results||[]).length});
   }
   if(p==="/internal/regional/clients"){
    if(permission!=="clients.read"||!has("read"))return bad("Regional clients permission denied.",403,"permission_denied");
    const r=await env.DB.prepare("SELECT v.user_id AS id,v.email,v.account_status,v.created_at,v.display_name,cp.company_name FROM v_country_assignment_review v LEFT JOIN client_profiles cp ON cp.user_id=v.user_id WHERE v.account_role='client' AND v.verified_country_code=? AND v.assignment_status='assigned' AND v.account_status<>'closed' ORDER BY v.created_at DESC LIMIT 100").bind(cc).all();
    return send({ok:true,country_code:cc,items:r.results||[],count:(r.results||[]).length});
   }
   if(p==="/internal/regional/editors"){
    if(permission!=="editors.read"||!has("read"))return bad("Regional editors permission denied.",403,"permission_denied");
    const r=await env.DB.prepare("SELECT v.user_id AS id,v.email,v.account_status,v.created_at,ep.display_name,ep.verification_status,ep.city,ep.state FROM v_country_assignment_review v LEFT JOIN editor_profiles ep ON ep.user_id=v.user_id WHERE v.account_role='editor' AND v.verified_country_code=? AND v.assignment_status='assigned' AND v.account_status<>'closed' ORDER BY v.created_at DESC LIMIT 100").bind(cc).all();
    return send({ok:true,country_code:cc,items:r.results||[],count:(r.results||[]).length});
   }
   if(p==="/internal/regional/tenders"){
    if(permission!=="tenders.read"||!has("read"))return bad("Regional tender permission denied.",403,"permission_denied");
    const r=await env.DB.prepare("SELECT t.id,t.project_id,t.title,t.scope_summary,t.bid_deadline,t.status,t.created_at FROM project_tenders t JOIN v_project_country_scope s ON s.project_id=t.project_id WHERE s.country_code=? AND s.country_scope_status='assigned' ORDER BY t.created_at DESC LIMIT 100").bind(cc).all();
    return send({ok:true,country_code:cc,items:r.results||[],count:(r.results||[]).length});
   }
   if(p==="/internal/regional/finance")return bad("Sensitive finance access requires separate legal and finance approval.",403,"sensitive_permission_locked");
   return bad("Regional endpoint not found.",404,"not_found");
  }catch(e){console.error("Regional data query failed","internal_error");return bad("Regional data is temporarily unavailable.",503,"regional_data_unavailable");}
 }

 if(m==="POST"&&p==="/internal/admin-authorizations/sync"){
  // Private server-to-server snapshot from the CSA Super Admin Worker only.
  if(env.ENVIRONMENT!=="staging"||!env.CSA_GLOBAL_ADMIN_SYNC_HMAC_SECRET)return bad("Admin authorization sync is not configured.",503,"sync_unavailable");
  const raw=await req.text();
  if(raw.length>65536)return bad("Authorization snapshot is too large.",413,"sync_payload_too_large");
  const ts=req.headers.get("x-csa-sync-timestamp")||"",nonce=req.headers.get("x-csa-sync-nonce")||"",sig=req.headers.get("x-csa-sync-signature")||"";
  const seconds=Number(ts),nowSeconds=Math.floor(Date.now()/1000);
  if(!/^\d{10}$/.test(ts)||Math.abs(nowSeconds-seconds)>60||!/^[a-f0-9-]{20,80}$/i.test(nonce)||!/^[a-f0-9]{64}$/i.test(sig))return bad("Invalid sync authentication headers.",401,"sync_auth_invalid");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw)));
  const bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
  const canonical="POST\n/internal/admin-authorizations/sync\n"+ts+"\n"+nonce+"\n"+bodyHash;
  const syncSecrets=[env.CSA_GLOBAL_ADMIN_SYNC_HMAC_SECRET,env.GLOBAL_API_SYNC_HMAC_SECRET,env.ADMIN_SYNC_HMAC_SECRET].filter(Boolean); let validCanonicalSecret=false; for(const secret of syncSecrets){if(constantTime(await hmacHex(secret,canonical),sig)){validCanonicalSecret=true;break;}}
  if(!validCanonicalSecret)return bad("Sync signature is invalid.",401,"sync_signature_invalid");
  let isolatedSchema=null;
  try{isolatedSchema=await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='view' AND name='v_tender_country_scope'").first();}catch{return bad("Isolated Global D1 is unavailable.",503,"isolated_database_unavailable");}
  if(!isolatedSchema)return bad("Isolated Global D1 binding is not configured.",503,"isolated_database_mismatch");
  let snapshot;
  try{snapshot=JSON.parse(raw);}catch{return bad("Invalid JSON snapshot.");}
  if(!Array.isArray(snapshot)||snapshot.length>100)return bad("Snapshot must be an array of at most 100 admin records.");
  const seenIds=new Set(),seenEmails=new Set(),records=[];
  for(const item of snapshot){
   const sourceId=txt(item?.source_admin_id,100),email=txt(item?.email,254).toLowerCase(),role=txt(item?.source_role,40),status=txt(item?.status,20),financeAccess=txt(item?.finance_access_level,10)||"none";
   if(!sourceId||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!["super_admin","project_admin","editor_admin","finance_admin","support_admin"].includes(role)||!["active","suspended","revoked"].includes(status)||!["none","read","write","manage"].includes(financeAccess))return bad("Snapshot contains an invalid admin record.");
   if(seenIds.has(sourceId)||seenEmails.has(email))return bad("Snapshot contains duplicate admin identities.");
   seenIds.add(sourceId);seenEmails.add(email);records.push({sourceId,email,role,status,financeAccess});
  }
  try{
   await env.DB.prepare("INSERT INTO admin_sync_nonces(nonce,expires_at) VALUES(?,?)").bind(nonce,nowSeconds+300).run();
  }catch{return bad("Sync nonce was already used.",409,"sync_replay");}
  const statements=[env.DB.prepare("UPDATE global_admin_authorizations SET status='revoked',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),synced_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')")];
  for(const a of records){
   statements.push(env.DB.prepare("INSERT INTO global_admin_authorizations(id,source_admin_id,email,source_role,status,finance_access_level) VALUES(?,?,?,?,?,?) ON CONFLICT(source_admin_id) DO UPDATE SET email=excluded.email,source_role=excluded.source_role,status=excluded.status,finance_access_level=excluded.finance_access_level,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),synced_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(uid("gauth"),a.sourceId,a.email,a.role,a.status,a.financeAccess));
   statements.push(env.DB.prepare("DELETE FROM global_admin_department_access WHERE source_admin_id=?").bind(a.sourceId));
   const departmentIds=a.role==="super_admin"?((await env.DB.prepare("SELECT id FROM global_departments WHERE status='active' ORDER BY id").all()).results||[]).map(x=>x.id):(({editor_admin:["dept-content-video"],project_admin:["dept-operations-events"],finance_admin:["dept-finance-accounts"],support_admin:["dept-sales-client"]})[a.role]||[]);
   if(a.status==="active")for(const departmentId of departmentIds){const level=a.role==="finance_admin"?(a.financeAccess==="read"?"read":(["write","manage"].includes(a.financeAccess)?"manage":"none")):"manage";if(level!=="none")statements.push(env.DB.prepare("INSERT INTO global_admin_department_access(id,source_admin_id,department_id,access_level,granted_by) VALUES(?,?,?,?,?)").bind(uid("deptaccess"),a.sourceId,departmentId,level,"superadmin_role_sync"));}
  }
  statements.push(env.DB.prepare("DELETE FROM admin_sync_nonces WHERE expires_at<?").bind(nowSeconds));
  await env.DB.batch(statements);
  return out({ok:true,synced:records.length,revoked_if_absent:true},200);
 }

 if(m==="POST"&&p==="/internal/superadmin/finance/refund-dashboard"){
  if(env.ENVIRONMENT!=="staging"||(!env.ADMIN_SYNC_HMAC_SECRET&&!env.GLOBAL_API_SYNC_HMAC_SECRET))return bad("Super Admin finance bridge is not configured.",503,"finance_bridge_unavailable");
  const raw=await req.text();
  if(raw.length>8192)return bad("Finance dashboard request is too large.",413,"finance_payload_too_large");
  const ts=req.headers.get("x-csa-sync-timestamp")||"",nonce=req.headers.get("x-csa-sync-nonce")||"",sig=req.headers.get("x-csa-sync-signature")||"";
  const seconds=Number(ts),nowSeconds=Math.floor(Date.now()/1000);
  if(!/^\d{10}$/.test(ts)||Math.abs(nowSeconds-seconds)>60||!/^[a-f0-9-]{20,80}$/i.test(nonce)||!/^[a-f0-9]{64}$/.test(sig))return bad("Invalid finance bridge authentication headers.",401,"finance_auth_invalid");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw)));
  const bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
  const canonical="POST\n/internal/superadmin/finance/refund-dashboard\n"+ts+"\n"+nonce+"\n"+bodyHash;
  const expected=await hmacHex(env.GLOBAL_API_SYNC_HMAC_SECRET||env.ADMIN_SYNC_HMAC_SECRET,canonical);
  if(!constantTime(expected,sig))return bad("Finance bridge signature is invalid.",401,"finance_signature_invalid");
  let actor;try{actor=JSON.parse(raw)}catch{return bad("Invalid finance dashboard request JSON.");}
  const actorId=txt(actor?.actor_admin_id,100),actorEmail=txt(actor?.actor_email,254).toLowerCase(),actorRole=txt(actor?.actor_role,40);
  if(!actorId||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(actorEmail)||!["super_admin","finance_admin"].includes(actorRole))return bad("Finance dashboard actor is not permitted.",403,"finance_actor_denied");
  if(actorRole==="finance_admin"){
   const authorized=await env.DB.prepare("SELECT finance_access_level FROM global_admin_authorizations WHERE source_admin_id=? AND email=? COLLATE NOCASE AND source_role='finance_admin' AND status='active' LIMIT 1").bind(actorId,actorEmail).first();
   if(authorized?.finance_access_level!=="read")return bad("Finance administrator read access is not active.",403,"finance_actor_inactive");
   if(actor.action)return bad("Finance Admin access is read-only.",403,"finance_read_only");
  }
  if(actorRole==="super_admin"&&!(env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).includes(actorEmail))return bad("Super Admin is not on the Global API allowlist.",403,"finance_superadmin_not_allowlisted");
  try{await env.DB.prepare("INSERT INTO admin_sync_nonces(nonce,expires_at) VALUES(?,?)").bind(nonce,nowSeconds+300).run();}
  catch{return bad("Finance bridge nonce was already used.",409,"finance_replay");}
  if(actor.action==="create_editor_deposit_refund"){
   const paymentId=txt(actor.payment_id,100);
   if(!paymentId||actor.confirm_manual_request!==true)return bad("Payment ID and explicit manual refund request confirmation are required.");
   const payment=await env.DB.prepare("SELECT p.id,p.user_id,p.project_id,p.offer_id,p.amount_minor,p.currency,p.provider,p.provider_payment_id,p.status,p.payment_type,u.role,u.account_status FROM payments p JOIN users u ON u.id=p.user_id WHERE p.id=?").bind(paymentId).first();
   if(!payment||payment.payment_type!=="editor_security_deposit"||payment.status!=="succeeded"||!payment.provider_payment_id||payment.role!=="editor"||payment.account_status!=="active")return bad("This payment is not an eligible verified Editor security deposit.",409,"editor_deposit_not_eligible");
   const profile=await env.DB.prepare("SELECT user_id FROM editor_profiles WHERE user_id=?").bind(payment.user_id).first();
   if(!profile)return bad("Editor profile not found.",409,"editor_profile_missing");
   const qc=await env.DB.prepare("SELECT s.id FROM assignments a JOIN work_submissions s ON s.assignment_id=a.id WHERE a.project_id=? AND a.offer_id=? AND a.editor_id=? AND s.qc_status='approved' ORDER BY s.submitted_at DESC LIMIT 1").bind(payment.project_id,payment.offer_id,payment.user_id).first();
   if(!qc)return bad("Deposit refund is available only after an approved QC submission.",409,"qc_approval_required");
   const ledgerState=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN entry_type='deposit_received' THEN 1 ELSE 0 END),0) AS received,COALESCE(SUM(CASE WHEN entry_type IN ('deposit_released','deposit_refunded') THEN 1 ELSE 0 END),0) AS settled FROM deposit_ledger WHERE payment_id=?").bind(paymentId).first();
   if(Number(ledgerState?.received||0)<1)return bad("Deposit receipt is missing from the ledger; reconcile the deposit before requesting a refund.",409,"deposit_ledger_receipt_missing");
   if(Number(ledgerState?.settled||0)>0)return bad("This deposit has already been released or refunded.",409,"deposit_already_settled");
   const existing=await env.DB.prepare("SELECT id,status,provider_refund_id FROM editor_deposit_refunds WHERE payment_id=?").bind(paymentId).first();
   if(existing)return out({ok:true,refund_id:existing.id,status:existing.status,provider_refund_id:existing.provider_refund_id||null,existing:true,provider_refund_started:false});
   const refundId=id(),key="manual-deposit-refund:"+paymentId,providerResponse=JSON.stringify({manual_request:true,provider:payment.provider,requested_by_admin_id:actorId,requested_by_email:actorEmail,recorded_at:new Date().toISOString()});
   await env.DB.prepare("INSERT INTO editor_deposit_refunds(id,payment_id,editor_id,project_id,amount_minor,currency,idempotency_key,status,provider_response,requested_by,requested_by_source_admin_id) VALUES(?,?,?,?,?,?,?,'pending',?,NULL,?)").bind(refundId,paymentId,payment.user_id,payment.project_id,payment.amount_minor,payment.currency,key,providerResponse,actorId).run();
   await log(env,null,"editor_deposit_refund_requested_manual","editor_deposit_refund",refundId,{payment_id:paymentId,amount_minor:payment.amount_minor,currency:payment.currency,actor_admin_id:actorId,actor_email:actorEmail,provider_refund_started:false});
   return out({ok:true,refund_id:refundId,payment_id:paymentId,status:"pending",provider_refund_started:false,manual_provider_action_required:true});
  }
  if(actor.action==="record_editor_deposit_settlement"){
   const refundId=txt(actor.refund_id,100),providerRefundId=txt(actor.provider_refund_id,120),settlementReference=txt(actor.settlement_reference,160),note=txt(actor.note,1000);
   if(!refundId||providerRefundId.length<3||!settlementReference||actor.confirm_provider_processed!==true)return bad("Refund ID, provider refund ID, settlement reference and explicit provider-completion confirmation are required.");
   const current=await env.DB.prepare("SELECT r.id,r.payment_id,r.editor_id,r.project_id,r.amount_minor,r.currency,r.status,r.provider_refund_id,p.offer_id,p.status AS payment_status,p.provider,p.provider_payment_id FROM editor_deposit_refunds r JOIN payments p ON p.id=r.payment_id WHERE r.id=?").bind(refundId).first();
   if(!current)return bad("Editor deposit refund request not found.",404);
   const verifyExistingSettlement=async()=>{
    const [savedRefund,payment,ledgerRows,providerIdConflicts]=await Promise.all([
     env.DB.prepare("SELECT status,provider_refund_id,amount_minor,currency,editor_id,project_id FROM editor_deposit_refunds WHERE id=? AND payment_id=?").bind(refundId,current.payment_id).first(),
     env.DB.prepare("SELECT status FROM payments WHERE id=?").bind(current.payment_id).first(),
     env.DB.prepare("SELECT id,editor_id,project_id,offer_id,amount_minor,currency,COUNT(*) OVER() AS records,(SELECT COUNT(*) FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_released') AS release_records FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_refunded'").bind(current.payment_id,current.payment_id).all(),
     env.DB.prepare("SELECT (SELECT COUNT(*) FROM editor_deposit_refunds WHERE provider_refund_id=? AND id<>?)+(SELECT COUNT(*) FROM client_refund_requests WHERE provider_refund_id=?) AS conflicts").bind(providerRefundId,refundId,providerRefundId).first()
    ]);
    const ledger=ledgerRows?.results?.length===1?ledgerRows.results[0]:null;
    const valid=Number(providerIdConflicts?.conflicts||0)===0&&!!savedRefund&&savedRefund.status==="processed"&&savedRefund.provider_refund_id===providerRefundId&&Number(savedRefund.amount_minor)===Number(current.amount_minor)&&savedRefund.currency===current.currency&&savedRefund.editor_id===current.editor_id&&savedRefund.project_id===current.project_id&&payment?.status==="refunded"&&!!ledger&&Number(ledger.records)===1&&Number(ledger.release_records)===0&&ledger.editor_id===current.editor_id&&ledger.project_id===current.project_id&&ledger.offer_id===current.offer_id&&Number(ledger.amount_minor)===Number(current.amount_minor)&&ledger.currency===current.currency;
    if(!valid){
     await log(env,null,"editor_deposit_refund_settlement_readback_failed","editor_deposit_refund",refundId,{payment_id:current.payment_id,provider_refund_id:providerRefundId,payment_status:payment?.status||null,refund_ledger_rows:ledgerRows?.results?.length||0,provider_id_conflicts:Number(providerIdConflicts?.conflicts||0)});
     return bad("Previously recorded Editor deposit refund does not pass exact payment and ledger verification. Finance reconciliation is required.",409,"editor_deposit_settlement_readback_failed");
    }
    return out({ok:true,refund_id:refundId,status:"processed",payment_status:payment.status,provider_refund_id:providerRefundId,idempotent:true});
   };
   if(current.status==="processed"&&current.provider_refund_id===providerRefundId)return await verifyExistingSettlement();
   if(!["pending","requesting","unknown","failed"].includes(current.status))return bad("This Editor deposit refund is not in a state that permits settlement.",409,"editor_refund_not_settleable");
   if(current.provider_refund_id&&current.provider_refund_id!==providerRefundId)return bad("A different provider refund ID is already recorded.",409,"editor_refund_provider_id_conflict");
   if(current.payment_status!=="succeeded"||!current.provider_payment_id)return bad("The original Editor deposit payment must be fully captured and not partially refunded before settlement.",409,"editor_deposit_payment_not_settleable");
   const ledgerState=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN entry_type='deposit_received' THEN 1 ELSE 0 END),0) AS received,COALESCE(SUM(CASE WHEN entry_type IN ('deposit_released','deposit_refunded') THEN 1 ELSE 0 END),0) AS settled FROM deposit_ledger WHERE payment_id=?").bind(current.payment_id).first();
   if(Number(ledgerState?.received||0)<1)return bad("Deposit receipt is missing from the ledger; reconcile before recording a refund.",409,"deposit_ledger_receipt_missing");
   if(Number(ledgerState?.settled||0)>0)return bad("This deposit has already been released or refunded.",409,"deposit_already_settled");
   const providerResponse=JSON.stringify({manual_confirmation:true,provider:current.provider,provider_refund_id:providerRefundId,settlement_reference:settlementReference,note:note||null,recorded_by_admin_id:actorId,recorded_by_email:actorEmail,recorded_at:new Date().toISOString()});
   let results;
   try{
    results=await env.DB.batch([
     env.DB.prepare("UPDATE editor_deposit_refunds SET status='processed',provider_refund_id=?,provider_response=?,settlement_reference=?,processed_by_source_admin_id=?,processed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('pending','requesting','unknown','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?) AND EXISTS(SELECT 1 FROM payments p WHERE p.id=editor_deposit_refunds.payment_id AND p.status='succeeded') AND (SELECT COUNT(*) FROM deposit_ledger dl WHERE dl.payment_id=editor_deposit_refunds.payment_id AND dl.entry_type='deposit_received' AND dl.editor_id=editor_deposit_refunds.editor_id AND dl.project_id=editor_deposit_refunds.project_id AND dl.offer_id=(SELECT offer_id FROM payments WHERE id=editor_deposit_refunds.payment_id) AND dl.amount_minor=editor_deposit_refunds.amount_minor AND dl.currency=editor_deposit_refunds.currency)=1 AND NOT EXISTS(SELECT 1 FROM deposit_ledger dl WHERE dl.payment_id=editor_deposit_refunds.payment_id AND dl.entry_type IN ('deposit_released','deposit_refunded')) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=? AND other.id<>editor_deposit_refunds.id) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=?)").bind(providerRefundId,providerResponse,settlementReference,actorId,refundId,providerRefundId,providerRefundId,providerRefundId),
     env.DB.prepare("UPDATE payments SET status='refunded',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='succeeded' AND EXISTS(SELECT 1 FROM editor_deposit_refunds WHERE id=? AND status='processed' AND provider_refund_id=?)").bind(current.payment_id,refundId,providerRefundId),
     env.DB.prepare("INSERT INTO deposit_ledger(id,editor_id,project_id,offer_id,payment_id,entry_type,amount_minor,currency,notes,created_by) SELECT ?,?,?,?,?, 'deposit_refunded', ?, ?, ?, NULL WHERE EXISTS(SELECT 1 FROM payments WHERE id=? AND status='refunded') AND EXISTS(SELECT 1 FROM editor_deposit_refunds WHERE id=? AND status='processed' AND provider_refund_id=?) AND NOT EXISTS(SELECT 1 FROM deposit_ledger WHERE payment_id=? AND entry_type IN ('deposit_released','deposit_refunded'))").bind(id(),current.editor_id,current.project_id,current.offer_id,current.payment_id,current.amount_minor,current.currency,JSON.stringify({provider_refund_id:providerRefundId,settlement_reference:settlementReference,manual_confirmation:true,actor_admin_id:actorId}),current.payment_id,refundId,providerRefundId,current.payment_id)
    ]);
   }catch(error){return bad("Editor deposit refund settlement could not be recorded. Check the provider refund ID and ledger state.",409,"editor_deposit_settlement_conflict");}
   if(!results?.[0]?.meta?.changes){
    const latest=await env.DB.prepare("SELECT status,provider_refund_id FROM editor_deposit_refunds WHERE id=?").bind(refundId).first();
    if(latest?.status==="processed"&&latest.provider_refund_id===providerRefundId)return await verifyExistingSettlement();
    return bad("Editor deposit refund was changed concurrently. Refresh the finance queue.",409,"editor_deposit_settlement_conflict");
   }
   const [savedRefund,payment,ledgerRows]=await Promise.all([
    env.DB.prepare("SELECT status,provider_refund_id,amount_minor,currency,editor_id,project_id FROM editor_deposit_refunds WHERE id=? AND payment_id=?").bind(refundId,current.payment_id).first(),
    env.DB.prepare("SELECT status FROM payments WHERE id=?").bind(current.payment_id).first(),
    env.DB.prepare("SELECT id,editor_id,project_id,offer_id,amount_minor,currency,COUNT(*) OVER() AS records,(SELECT COUNT(*) FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_released') AS release_records FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_refunded'").bind(current.payment_id,current.payment_id).all()
   ]);
   const refundLedger=ledgerRows?.results?.length===1?ledgerRows.results[0]:null;
   if(!results?.[1]?.meta?.changes||!results?.[2]?.meta?.changes||!savedRefund||savedRefund.status!=="processed"||savedRefund.provider_refund_id!==providerRefundId||Number(savedRefund.amount_minor)!==Number(current.amount_minor)||savedRefund.currency!==current.currency||savedRefund.editor_id!==current.editor_id||savedRefund.project_id!==current.project_id||payment?.status!=="refunded"||!refundLedger||Number(refundLedger.records)!==1||Number(refundLedger.release_records)!==0||refundLedger.editor_id!==current.editor_id||refundLedger.project_id!==current.project_id||refundLedger.offer_id!==current.offer_id||Number(refundLedger.amount_minor)!==Number(current.amount_minor)||refundLedger.currency!==current.currency){
    await log(env,null,"editor_deposit_refund_settlement_readback_failed","editor_deposit_refund",refundId,{payment_id:current.payment_id,provider_refund_id:providerRefundId,payment_status:payment?.status||null,refund_ledger_rows:ledgerRows?.results?.length||0});
    return bad("Editor deposit refund was recorded but its payment and exact ledger readback failed. Finance reconciliation is required.",409,"editor_deposit_settlement_readback_failed");
   }
   await log(env,null,"editor_deposit_refund_processed_manual","editor_deposit_refund",refundId,{payment_id:current.payment_id,amount_minor:current.amount_minor,currency:current.currency,provider_refund_id:providerRefundId,settlement_reference:settlementReference,actor_admin_id:actorId,actor_email:actorEmail,manual_confirmation:true});
   return out({ok:true,refund_id:refundId,status:"processed",payment_status:payment.status,provider_refund_id:providerRefundId,manual_confirmation:true,provider_refund_started:false});
  }
  if(actor.action==="create_editor_payout"){
   const offerId=txt(actor.offer_id,100);
   if(!offerId)return bad("Offer ID is required.");
   const readiness=await env.DB.prepare("SELECT o.id AS offer_id,o.project_id,o.editor_id,o.proposed_fee_minor,o.fee_currency,o.status AS offer_status,a.id AS assignment_id,a.status AS assignment_status,p.status AS project_status,q.id AS quote_id,q.total_amount_minor,q.base_cost_minor,q.currency AS quote_currency,(SELECT COALESCE(SUM(pay.amount_minor),0) FROM payments pay WHERE pay.quote_id=q.id AND pay.payment_type IN ('client_advance','client_balance') AND pay.status='succeeded') AS paid_minor,(SELECT COUNT(*) FROM work_submissions s WHERE s.assignment_id=a.id AND s.qc_status='approved') AS approved_submissions,(SELECT COUNT(*) FROM client_refund_requests cr JOIN payments pay ON pay.id=cr.payment_id WHERE pay.quote_id=q.id AND cr.status IN ('requested','under_review','approved','processing','unknown')) AS open_refunds FROM project_offers o JOIN assignments a ON a.offer_id=o.id AND a.project_id=o.project_id AND a.editor_id=o.editor_id JOIN projects p ON p.id=o.project_id JOIN client_quotes q ON q.project_id=p.id AND q.status='accepted' WHERE o.id=? ORDER BY q.created_at DESC LIMIT 1").bind(offerId).first();
   if(!readiness)return bad("Completed project, assignment and accepted quote were not found for this offer.",404);const countryBlock=await projectCountryFeatureBlock(env,readiness.project_id,"payouts",readiness.editor_id);if(countryBlock)return countryBlock;
   if(readiness.project_status!=="completed"||readiness.assignment_status!=="completed"||readiness.offer_status!=="assigned")return bad("Payout can be created only after client approval and project completion.",409,"payout_not_ready");
   if(Number(readiness.approved_submissions)<1)return bad("A QC-approved deliverable is required before payout.",409,"payout_qc_required");
   if(Number(readiness.paid_minor)<Number(readiness.total_amount_minor))return bad("The full client quotation must be paid before payout.",409,"payout_client_balance_due");
   if(Number(readiness.open_refunds)>0)return bad("Resolve open client refund requests before creating an Editor payout.",409,"payout_refund_hold");
   if(readiness.quote_currency!==readiness.fee_currency||Number(readiness.base_cost_minor)!==Number(readiness.proposed_fee_minor))return bad("Editor fee does not match the accepted quotation base cost.",409,"payout_amount_mismatch");
   const existing=await env.DB.prepare("SELECT id,status,amount_minor,currency FROM editor_payouts WHERE offer_id=?").bind(offerId).first();
   if(existing){if(existing.status==="cancelled")return bad("This payout was cancelled and requires manual Finance review.",409);return out({ok:true,payout_id:existing.id,status:existing.status,amount_minor:existing.amount_minor,currency:existing.currency,existing:true});}
   const payoutId=id();
   try{await env.DB.prepare("INSERT INTO editor_payouts(id,offer_id,project_id,editor_id,amount_minor,currency,status,created_by,note) VALUES(?,?,?,?,?,?,'pending_approval',?,?)").bind(payoutId,readiness.offer_id,readiness.project_id,readiness.editor_id,readiness.proposed_fee_minor,readiness.fee_currency,actorId,"Created by Finance after completed project and full client payment.").run();}
   catch(error){const found=await env.DB.prepare("SELECT id,status,amount_minor,currency FROM editor_payouts WHERE offer_id=?").bind(offerId).first();if(found)return out({ok:true,payout_id:found.id,status:found.status,amount_minor:found.amount_minor,currency:found.currency,existing:true});return bad("Editor payout could not be created.",409,"payout_create_conflict");}
   await log(env,null,"editor_payout_created","editor_payout",payoutId,{offer_id:offerId,project_id:readiness.project_id,editor_id:readiness.editor_id,amount_minor:readiness.proposed_fee_minor,currency:readiness.fee_currency,actor_admin_id:actorId,actor_email:actorEmail});
   return out({ok:true,payout_id:payoutId,status:"pending_approval",amount_minor:readiness.proposed_fee_minor,currency:readiness.fee_currency});
  }
  if(actor.action==="approve_editor_payout"){
   const payoutId=txt(actor.payout_id,100),note=txt(actor.note,1000);
   if(!payoutId)return bad("Payout ID is required.");
   const payout=await env.DB.prepare("SELECT id,offer_id,project_id,editor_id,status,amount_minor,currency FROM editor_payouts WHERE id=?").bind(payoutId).first();
   if(!payout)return bad("Editor payout not found.",404);
   if(payout.status==="approved"||payout.status==="paid")return out({ok:true,payout_id:payoutId,status:payout.status,idempotent:true});
   if(payout.status!=="pending_approval")return bad("Only a pending payout can be approved.",409,"payout_state_conflict");const countryBlock=await projectCountryFeatureBlock(env,payout.project_id,"payouts",payout.editor_id);if(countryBlock)return countryBlock;
   const ready=await env.DB.prepare("SELECT p.status AS project_status,a.status AS assignment_status,o.status AS offer_status,o.proposed_fee_minor,o.fee_currency,q.total_amount_minor,q.base_cost_minor,q.currency AS quote_currency,(SELECT COALESCE(SUM(pay.amount_minor),0) FROM payments pay WHERE pay.quote_id=q.id AND pay.payment_type IN ('client_advance','client_balance') AND pay.status='succeeded') AS paid_minor,(SELECT COUNT(*) FROM work_submissions s WHERE s.assignment_id=a.id AND s.qc_status='approved') AS approved_submissions,(SELECT COUNT(*) FROM client_refund_requests cr JOIN payments pay ON pay.id=cr.payment_id WHERE pay.quote_id=q.id AND cr.status IN ('requested','under_review','approved','processing','unknown')) AS open_refunds FROM projects p JOIN assignments a ON a.project_id=p.id AND a.offer_id=? AND a.editor_id=? JOIN project_offers o ON o.id=a.offer_id JOIN client_quotes q ON q.project_id=p.id AND q.status='accepted' WHERE p.id=? ORDER BY q.created_at DESC LIMIT 1").bind(payout.offer_id,payout.editor_id,payout.project_id).first();
   if(!ready||ready.project_status!=="completed"||ready.assignment_status!=="completed"||ready.offer_status!=="assigned"||Number(ready.approved_submissions)<1||Number(ready.paid_minor)<Number(ready.total_amount_minor)||Number(ready.open_refunds)>0||ready.quote_currency!==ready.fee_currency||Number(ready.base_cost_minor)!==Number(ready.proposed_fee_minor))return bad("Payout readiness checks failed. Resolve project, client payment or refund issues first.",409,"payout_readiness_failed");
   const updated=await env.DB.prepare("UPDATE editor_payouts SET status='approved',approved_by=?,approved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),note=COALESCE(?,note),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending_approval'").bind(actorId,note||null,payoutId).run();
   if(!updated.meta?.changes)return bad("Payout changed while being reviewed. Refresh the queue.",409,"payout_state_conflict");
   await log(env,null,"editor_payout_approved","editor_payout",payoutId,{amount_minor:payout.amount_minor,currency:payout.currency,actor_admin_id:actorId,actor_email:actorEmail,note:note||null});
   return out({ok:true,payout_id:payoutId,status:"approved"});
  }
  if(actor.action==="record_editor_payout_paid"){
   const payoutId=txt(actor.payout_id,100),paymentReference=txt(actor.payment_reference,160),note=txt(actor.note,1000);
   if(!payoutId||paymentReference.length<5||actor.confirm_transfer_completed!==true)return bad("Payout ID, bank transfer reference and explicit transfer-completed confirmation are required.");
   const payout=await env.DB.prepare("SELECT id,offer_id,project_id,editor_id,status,amount_minor,currency,payment_reference FROM editor_payouts WHERE id=?").bind(payoutId).first();
   if(!payout)return bad("Editor payout not found.",404);
   if(payout.status==="paid"&&String(payout.payment_reference||"").trim().toLowerCase()===paymentReference.trim().toLowerCase()){
    const existingPayments=await env.DB.prepare("SELECT id,user_id,project_id,offer_id,payment_type,amount_minor,currency,provider,provider_payment_id,idempotency_key,status FROM payments WHERE idempotency_key=? OR LOWER(TRIM(provider_payment_id))=LOWER(TRIM(?))").bind("editor-payout:"+payoutId,paymentReference).all();
    const matches=existingPayments?.results||[];
    const payment=matches.length===1?matches[0]:null;
    if(!payment||payment.offer_id!==payout.offer_id||payment.user_id!==payout.editor_id||payment.project_id!==payout.project_id||payment.payment_type!=="editor_payout"||Number(payment.amount_minor)!==Number(payout.amount_minor)||payment.currency!==payout.currency||payment.provider!=="manual_bank_transfer"||String(payment.provider_payment_id||"").trim().toLowerCase()!==paymentReference.trim().toLowerCase()||payment.idempotency_key!=="editor-payout:"+payoutId||payment.status!=="succeeded")return bad("Payout is marked paid but its payment ledger is missing, duplicated or mismatched. Finance reconciliation is required before retrying.",409,"payout_ledger_reconciliation_required");
    return out({ok:true,payout_id:payoutId,status:"paid",payment_id:payment.id,idempotent:true});
   }
   if(payout.status!=="approved"||payout.payment_reference)return bad("Only an approved unpaid payout can be recorded as paid.",409,"payout_state_conflict");const countryBlock=await projectCountryFeatureBlock(env,payout.project_id,"payouts",payout.editor_id);if(countryBlock)return countryBlock;
   const ready=await env.DB.prepare("SELECT p.status AS project_status,a.status AS assignment_status,o.status AS offer_status,o.proposed_fee_minor,o.fee_currency,q.total_amount_minor,q.base_cost_minor,q.currency AS quote_currency,(SELECT COALESCE(SUM(pay.amount_minor),0) FROM payments pay WHERE pay.quote_id=q.id AND pay.payment_type IN ('client_advance','client_balance') AND pay.status='succeeded') AS paid_minor,(SELECT COUNT(*) FROM work_submissions s WHERE s.assignment_id=a.id AND s.qc_status='approved') AS approved_submissions,(SELECT COUNT(*) FROM client_refund_requests cr JOIN payments pay ON pay.id=cr.payment_id WHERE pay.quote_id=q.id AND cr.status IN ('requested','under_review','approved','processing','unknown')) AS open_refunds FROM projects p JOIN assignments a ON a.project_id=p.id AND a.offer_id=? AND a.editor_id=? JOIN project_offers o ON o.id=a.offer_id JOIN client_quotes q ON q.project_id=p.id AND q.status='accepted' WHERE p.id=? ORDER BY q.created_at DESC LIMIT 1").bind(payout.offer_id,payout.editor_id,payout.project_id).first();
   if(!ready||ready.project_status!=="completed"||ready.assignment_status!=="completed"||ready.offer_status!=="assigned"||Number(ready.approved_submissions)<1||Number(ready.paid_minor)<Number(ready.total_amount_minor)||Number(ready.open_refunds)>0||ready.quote_currency!==ready.fee_currency||Number(ready.base_cost_minor)!==Number(ready.proposed_fee_minor))return bad("Payout readiness checks failed. Resolve project, client payment or refund issues first.",409,"payout_readiness_failed");
   const prior=await env.DB.prepare("SELECT id,offer_id,payment_type,amount_minor FROM payments WHERE LOWER(TRIM(provider_payment_id))=LOWER(TRIM(?))").bind(paymentReference).first();
   if(prior)return bad("This bank transfer reference is already recorded against another payment.",409,"payout_reference_used");
   let result;
   try{
    result=await env.DB.batch([
     env.DB.prepare("UPDATE editor_payouts SET status='paid',paid_by=?,paid_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),payment_reference=?,note=CASE WHEN ? IS NULL OR ?='' THEN note ELSE ? END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='approved' AND payment_reference IS NULL AND NOT EXISTS(SELECT 1 FROM editor_payouts other WHERE other.id<>editor_payouts.id AND other.status='paid' AND LOWER(TRIM(other.payment_reference))=LOWER(TRIM(?))) AND NOT EXISTS(SELECT 1 FROM payments existing WHERE LOWER(TRIM(existing.provider_payment_id))=LOWER(TRIM(?)) OR existing.idempotency_key='editor-payout:'||editor_payouts.id) AND NOT EXISTS(SELECT 1 FROM client_refund_requests cr JOIN payments cp ON cp.id=cr.payment_id WHERE cp.project_id=editor_payouts.project_id AND cp.payment_type IN ('client_advance','client_balance') AND cr.status IN ('requested','under_review','approved','processing','unknown'))").bind(actorId,paymentReference,note||null,note||null,note||null,payoutId,paymentReference,paymentReference),
     env.DB.prepare("INSERT INTO payments(id,user_id,project_id,offer_id,payment_type,amount_minor,currency,provider,provider_payment_id,idempotency_key,status,verified_at) SELECT ?,editor_id,project_id,offer_id,'editor_payout',amount_minor,currency,'manual_bank_transfer',?,'editor-payout:'||id,'succeeded',strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM editor_payouts WHERE id=? AND status='paid' AND payment_reference=? AND NOT EXISTS(SELECT 1 FROM payments existing WHERE existing.idempotency_key='editor-payout:'||editor_payouts.id)").bind(id(),paymentReference,payoutId,paymentReference)
    ]);
   }catch(error){return bad("Payout transfer record could not be saved. Check that the bank reference is unique.",409,"payout_payment_record_conflict");}
   if(!result?.[0]?.meta?.changes||!result?.[1]?.meta?.changes)return bad("Payout status or payment record did not update. Refresh the queue.",409,"payout_state_conflict");
   const paymentRows=await env.DB.prepare("SELECT id,user_id,project_id,offer_id,payment_type,amount_minor,currency,provider,provider_payment_id,idempotency_key,status FROM payments WHERE idempotency_key=? OR LOWER(TRIM(provider_payment_id))=LOWER(TRIM(?))").bind("editor-payout:"+payoutId,paymentReference).all();
   const paymentMatches=paymentRows?.results||[];
   const payment=paymentMatches.length===1?paymentMatches[0]:null;
   if(!payment||payment.offer_id!==payout.offer_id||payment.user_id!==payout.editor_id||payment.project_id!==payout.project_id||payment.payment_type!=="editor_payout"||Number(payment.amount_minor)!==Number(payout.amount_minor)||payment.currency!==payout.currency||payment.provider!=="manual_bank_transfer"||String(payment.provider_payment_id||"").trim().toLowerCase()!==paymentReference.trim().toLowerCase()||payment.idempotency_key!=="editor-payout:"+payoutId||payment.status!=="succeeded")return bad("Payout was claimed but the matching payment ledger could not be verified. Finance reconciliation is required.",409,"payout_ledger_readback_failed");
   await log(env,null,"editor_payout_paid_recorded","editor_payout",payoutId,{payment_id:payment.id,amount_minor:payout.amount_minor,currency:payout.currency,payment_reference:paymentReference,actor_admin_id:actorId,actor_email:actorEmail,manual_confirmation:true});
   return out({ok:true,payout_id:payoutId,status:"paid",payment_id:payment.id,provider:"manual_bank_transfer",payment_reference:paymentReference,transfer_initiated:false});
  }
  if(actor.action==="review_client_refund"){
   const refundId=txt(actor.refund_id,100),action=txt(actor.review_action,30),note=txt(actor.review_note,1000);
   const transitions={under_review:"under_review",approve:"approved",reject:"rejected",start_processing:"processing"};
   if(!refundId||!Object.prototype.hasOwnProperty.call(transitions,action))return bad("Refund ID and a supported review action are required.");
   if(action==="reject"&&note.length<3)return bad("A rejection reason is required.");
   const current=await env.DB.prepare("SELECT id,status FROM client_refund_requests WHERE id=?").bind(refundId).first();
   if(!current)return bad("Client refund request not found.",404);
   const allowed=action==="start_processing"?current.status==="approved":["requested","under_review"].includes(current.status);
   if(!allowed)return bad("This refund request is not in a state that permits this action.",409,"refund_review_conflict");
   const next=transitions[action];
   const updated=await env.DB.prepare("UPDATE client_refund_requests SET status=?,reviewed_by=NULL,reviewed_by_source_admin_id=?,review_note=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status=?").bind(next,actorId,note||null,refundId,current.status).run();
   if(!updated.meta?.changes)return bad("This refund request was updated by another reviewer. Refresh the queue.",409,"refund_review_conflict");
   await log(env,null,"client_refund_"+next,"client_refund",refundId,{action,review_note:note||null,actor_admin_id:actorId,actor_email:actorEmail,provider_refund_started:false});
   return out({ok:true,refund_id:refundId,status:next,provider_refund_started:false});
  }
  if(actor.action==="record_client_refund_settlement"){
   const refundId=txt(actor.refund_id,100),providerRefundId=txt(actor.provider_refund_id,120),settlementReference=txt(actor.settlement_reference,160),note=txt(actor.note,1000);
   if(!refundId||providerRefundId.length<3||!settlementReference||actor.confirm_provider_processed!==true)return bad("Refund ID, provider refund ID, settlement reference and explicit provider-completion confirmation are required.");
   const current=await env.DB.prepare("SELECT r.id,r.payment_id,r.client_id,r.project_id,r.amount_minor,r.currency,r.status,r.provider_refund_id,p.user_id AS payment_user_id,p.project_id AS payment_project_id,p.currency AS payment_currency,p.amount_minor AS payment_amount_minor,p.status AS payment_status,p.provider,p.provider_payment_id FROM client_refund_requests r JOIN payments p ON p.id=r.payment_id WHERE r.id=?").bind(refundId).first();
   if(!current)return bad("Client refund request not found.",404);
   const verifyExistingSettlement=async()=>{
    const [savedRefund,totals,payment,providerIdConflicts]=await Promise.all([
     env.DB.prepare("SELECT status,provider_refund_id,amount_minor,currency FROM client_refund_requests WHERE id=? AND payment_id=?").bind(refundId,current.payment_id).first(),
     env.DB.prepare("SELECT COALESCE(SUM(amount_minor),0) AS total FROM client_refund_requests WHERE payment_id=? AND status='processed'").bind(current.payment_id).first(),
     env.DB.prepare("SELECT status,amount_minor FROM payments WHERE id=?").bind(current.payment_id).first(),
     env.DB.prepare("SELECT (SELECT COUNT(*) FROM client_refund_requests WHERE provider_refund_id=? AND id<>?)+(SELECT COUNT(*) FROM editor_deposit_refunds WHERE provider_refund_id=?) AS conflicts").bind(providerRefundId,refundId,providerRefundId).first()
    ]);
    const total=Number(totals?.total||0),paymentAmount=Number(payment?.amount_minor||0);
    const expectedPaymentStatus=total>=paymentAmount?"refunded":"partially_refunded";
    const valid=Number(providerIdConflicts?.conflicts||0)===0&&!!savedRefund&&savedRefund.status==="processed"&&savedRefund.provider_refund_id===providerRefundId&&Number(savedRefund.amount_minor)===Number(current.amount_minor)&&savedRefund.currency===current.currency&&total<=paymentAmount&&payment?.status===expectedPaymentStatus;
    if(!valid){
     await log(env,null,"client_refund_settlement_readback_failed","client_refund",refundId,{payment_id:current.payment_id,provider_refund_id:providerRefundId,payment_status:payment?.status||null,processed_refund_total_minor:total,provider_id_conflicts:Number(providerIdConflicts?.conflicts||0)});
     return bad("Previously recorded Client refund does not pass exact refund, payment total and provider identity verification. Finance reconciliation is required.",409,"refund_settlement_readback_failed");
    }
    return out({ok:true,refund_id:refundId,status:"processed",payment_status:payment.status,provider_refund_id:providerRefundId,idempotent:true});
   };
   if(current.status==="processed"&&current.provider_refund_id===providerRefundId)return await verifyExistingSettlement();
   if(!["approved","processing","unknown","failed"].includes(current.status))return bad("Only approved, processing, unknown or failed refunds can be recorded as externally settled.",409,"refund_not_settleable");
   if(current.provider_refund_id&&current.provider_refund_id!==providerRefundId)return bad("A different provider refund ID is already recorded for this request.",409,"refund_provider_id_conflict");
   if(current.client_id!==current.payment_user_id||current.project_id!==current.payment_project_id||String(current.currency||"").toUpperCase()!==String(current.payment_currency||"").toUpperCase())return bad("Refund ownership, project or currency does not match the original payment. Finance reconciliation is required.",409,"refund_payment_identity_mismatch");
   if(!["succeeded","partially_refunded"].includes(current.payment_status)||!current.provider_payment_id)return bad("The original payment is not verified and eligible for settlement.",409,"payment_not_settleable");
   const providerResponse=JSON.stringify({manual_confirmation:true,provider:current.provider,provider_refund_id:providerRefundId,settlement_reference:settlementReference,note:note||null,recorded_by_admin_id:actorId,recorded_by_email:actorEmail,recorded_at:new Date().toISOString()});
   let results;
   try{
    results=await env.DB.batch([
     env.DB.prepare("UPDATE client_refund_requests SET status='processed',provider_refund_id=?,provider_response_json=?,processed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('approved','processing','unknown','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?) AND amount_minor <= (SELECT p.amount_minor-COALESCE((SELECT SUM(x.amount_minor) FROM client_refund_requests x WHERE x.payment_id=p.id AND x.status='processed' AND x.id<>?),0) FROM payments p WHERE p.id=client_refund_requests.payment_id) AND EXISTS(SELECT 1 FROM payments p WHERE p.id=client_refund_requests.payment_id AND p.status IN ('succeeded','partially_refunded') AND p.provider_payment_id IS NOT NULL AND p.user_id=client_refund_requests.client_id AND p.project_id=client_refund_requests.project_id AND UPPER(p.currency)=UPPER(client_refund_requests.currency)) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=? AND other.id<>client_refund_requests.id) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=?)").bind(providerRefundId,providerResponse,refundId,providerRefundId,refundId,providerRefundId,providerRefundId),
     env.DB.prepare("UPDATE payments SET status=CASE WHEN (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')>=amount_minor THEN 'refunded' ELSE 'partially_refunded' END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('succeeded','partially_refunded') AND EXISTS(SELECT 1 FROM client_refund_requests WHERE id=? AND status='processed' AND provider_refund_id=?)").bind(current.payment_id,current.payment_id,refundId,providerRefundId)
    ]);
   }catch(error){return bad("Settlement could not be recorded. Check that the provider refund ID has not been used on another request.",409,"refund_settlement_conflict");}
   if(!results?.[0]?.meta?.changes)return bad("Refund was changed concurrently or the remaining refundable balance is insufficient.",409,"refund_settlement_conflict");
   const [savedRefund,totals]=await Promise.all([
    env.DB.prepare("SELECT status,provider_refund_id,amount_minor,currency FROM client_refund_requests WHERE id=? AND payment_id=?").bind(refundId,current.payment_id).first(),
    env.DB.prepare("SELECT COALESCE(SUM(amount_minor),0) AS total FROM client_refund_requests WHERE payment_id=? AND status='processed'").bind(current.payment_id).first()
   ]);
   const expectedPaymentStatus=Number(totals?.total||0)>=Number(current.payment_amount_minor)?"refunded":"partially_refunded";
   const payment=await env.DB.prepare("SELECT status FROM payments WHERE id=?").bind(current.payment_id).first();
   if(!savedRefund||savedRefund.status!=="processed"||savedRefund.provider_refund_id!==providerRefundId||Number(savedRefund.amount_minor)!==Number(current.amount_minor)||savedRefund.currency!==current.currency||Number(totals?.total||0)>Number(current.payment_amount_minor)||payment?.status!==expectedPaymentStatus){
    return bad("Refund settlement was recorded but its persisted refund and payment totals failed readback verification. Finance reconciliation is required.",409,"refund_settlement_readback_failed");
   }
   await log(env,null,"client_refund_processed","client_refund",refundId,{payment_id:current.payment_id,amount_minor:current.amount_minor,currency:current.currency,provider_refund_id:providerRefundId,settlement_reference:settlementReference,actor_admin_id:actorId,actor_email:actorEmail,manual_confirmation:true});
   return out({ok:true,refund_id:refundId,status:"processed",payment_status:payment.status,provider_refund_id:providerRefundId,manual_confirmation:true,provider_refund_started:false});
  }
  const results=await env.DB.batch([
   env.DB.prepare("SELECT status,currency,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor FROM client_refund_requests GROUP BY status,currency ORDER BY currency,status"),
   env.DB.prepare("SELECT currency,COUNT(*) AS total_requests,COALESCE(SUM(amount_minor),0) AS total_amount_minor,COALESCE(SUM(CASE WHEN status='processed' THEN amount_minor ELSE 0 END),0) AS processed_amount_minor,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN amount_minor ELSE 0 END),0) AS pending_amount_minor,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN 1 ELSE 0 END),0) AS pending_records,COALESCE(SUM(CASE WHEN status IN ('failed','unknown') THEN 1 ELSE 0 END),0) AS attention_records FROM client_refund_requests GROUP BY currency ORDER BY currency"),
   env.DB.prepare("SELECT COUNT(*) AS total_records,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN 1 ELSE 0 END),0) AS pending_records,COALESCE(SUM(CASE WHEN status='processed' THEN 1 ELSE 0 END),0) AS processed_records,COALESCE(SUM(CASE WHEN status IN ('failed','unknown') THEN 1 ELSE 0 END),0) AS attention_records FROM client_refund_requests"),
   env.DB.prepare("SELECT r.id,r.payment_id,r.client_id,r.project_id,r.amount_minor,r.currency,r.reason,r.status,r.review_note,r.provider_refund_id,r.created_at,r.updated_at,u.email AS client_email FROM client_refund_requests r JOIN users u ON u.id=r.client_id ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'under_review' THEN 1 WHEN 'approved' THEN 2 WHEN 'processing' THEN 3 WHEN 'unknown' THEN 4 WHEN 'failed' THEN 5 ELSE 6 END,r.created_at DESC LIMIT 10"),
   env.DB.prepare("SELECT currency,COUNT(*) AS total_records,COALESCE(SUM(amount_minor),0) AS gross_amount_minor,COALESCE(SUM(CASE WHEN status='succeeded' THEN amount_minor ELSE 0 END),0) AS succeeded_amount_minor,COALESCE(SUM(CASE WHEN status IN ('created','pending') THEN amount_minor ELSE 0 END),0) AS pending_amount_minor,COALESCE(SUM(CASE WHEN status IN ('failed','reversed') THEN amount_minor ELSE 0 END),0) AS attention_amount_minor FROM payments GROUP BY currency ORDER BY currency"),
   env.DB.prepare("SELECT payment_type,status,currency,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor FROM payments GROUP BY payment_type,status,currency ORDER BY currency,payment_type,status"),
   env.DB.prepare("SELECT event_type,COUNT(*) AS records,COALESCE(SUM(CASE WHEN payment_id IS NULL THEN 1 ELSE 0 END),0) AS unlinked_records FROM payment_webhook_events GROUP BY event_type ORDER BY event_type"),
   env.DB.prepare("SELECT currency,entry_type,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor FROM deposit_ledger GROUP BY currency,entry_type ORDER BY currency,entry_type"),
   env.DB.prepare("SELECT currency,status,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor FROM editor_payouts GROUP BY currency,status ORDER BY currency,status"),
   env.DB.prepare("SELECT currency,status,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor FROM editor_deposit_refunds GROUP BY currency,status ORDER BY currency,status"),
   env.DB.prepare("SELECT (SELECT COUNT(*) FROM payments WHERE status='succeeded' AND verified_at IS NULL) AS succeeded_without_verified_at,(SELECT COUNT(*) FROM payments WHERE status='succeeded' AND provider_payment_id IS NULL) AS succeeded_without_provider_payment_id,(SELECT COUNT(*) FROM payments WHERE provider='razorpay' AND status='created' AND provider_order_id IS NULL) AS payment_order_reservations_unlinked,(SELECT COUNT(*) FROM payment_webhook_events WHERE payment_id IS NULL) AS webhook_events_without_payment,(SELECT COUNT(*) FROM editor_payouts WHERE status='paid' AND (payment_reference IS NULL OR TRIM(payment_reference)='')) AS paid_payouts_without_reference,(SELECT COUNT(*) FROM client_refund_requests WHERE status IN ('approved','processing','unknown','failed') AND provider_refund_id IS NULL) AS client_refunds_without_provider_id,(SELECT COUNT(*) FROM editor_deposit_refunds WHERE status IN ('unknown','failed')) AS editor_refunds_needing_attention,(SELECT COUNT(*) FROM editor_deposit_refunds WHERE status IN ('requesting','pending') AND provider_refund_id IS NULL) AS editor_refunds_without_provider_id,(SELECT COUNT(*) FROM deposit_ledger WHERE entry_type='deposit_received' AND payment_id IS NULL) AS deposit_received_without_payment,(SELECT COUNT(*) FROM editor_deposit_refunds r WHERE r.status='processed' AND NOT EXISTS(SELECT 1 FROM deposit_ledger d WHERE d.payment_id=r.payment_id AND d.entry_type='deposit_refunded')) AS processed_editor_refunds_missing_ledger, (SELECT COUNT(*) FROM payments p WHERE p.payment_type='editor_security_deposit' AND p.status='succeeded' AND p.provider_payment_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM deposit_ledger d WHERE d.payment_id=p.id AND d.entry_type='deposit_received')) AS editor_deposit_payments_missing_received_ledger, (SELECT COUNT(*) FROM editor_payouts ep WHERE ep.status='paid' AND NOT EXISTS(SELECT 1 FROM payments pay WHERE pay.offer_id=ep.offer_id AND pay.payment_type='editor_payout' AND pay.status='succeeded')) AS paid_payouts_missing_payment_record, (SELECT COUNT(*) FROM projects p JOIN assignments a ON a.project_id=p.id AND a.status='completed' JOIN project_offers o ON o.id=a.offer_id WHERE p.status='completed' AND NOT EXISTS(SELECT 1 FROM editor_payouts ep WHERE ep.offer_id=o.id)) AS completed_projects_without_payout"),
   env.DB.prepare("SELECT p.id AS payment_id,p.user_id AS editor_id,p.project_id,p.offer_id,p.amount_minor,p.currency,p.provider_payment_id,pr.public_project_code,pr.title FROM payments p JOIN users u ON u.id=p.user_id JOIN editor_profiles e ON e.user_id=p.user_id JOIN projects pr ON pr.id=p.project_id JOIN assignments a ON a.project_id=p.project_id AND a.offer_id=p.offer_id AND a.editor_id=p.user_id JOIN work_submissions s ON s.assignment_id=a.id AND s.qc_status='approved' WHERE p.payment_type='editor_security_deposit' AND p.status='succeeded' AND p.provider_payment_id IS NOT NULL AND EXISTS(SELECT 1 FROM deposit_ledger d WHERE d.payment_id=p.id AND d.entry_type='deposit_received') AND NOT EXISTS(SELECT 1 FROM deposit_ledger d WHERE d.payment_id=p.id AND d.entry_type IN ('deposit_released','deposit_refunded')) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds r WHERE r.payment_id=p.id) GROUP BY p.id ORDER BY MIN(s.submitted_at) ASC LIMIT 100"),
   env.DB.prepare("SELECT r.id,r.payment_id,r.editor_id,r.project_id,r.amount_minor,r.currency,r.status,r.provider_refund_id,r.settlement_reference,r.processed_at,r.created_at,r.updated_at FROM editor_deposit_refunds r ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'requesting' THEN 1 WHEN 'unknown' THEN 2 WHEN 'failed' THEN 3 ELSE 4 END,r.created_at DESC LIMIT 100"),
   env.DB.prepare("SELECT ep.id,ep.offer_id,ep.project_id,ep.editor_id,ep.amount_minor,ep.currency,ep.status,ep.payment_reference,ep.created_at,ep.approved_at,ep.paid_at,p.public_project_code,p.title,e.display_name,e.public_editor_code,(SELECT id FROM payments pay WHERE pay.offer_id=ep.offer_id AND pay.payment_type='editor_payout' ORDER BY pay.created_at DESC LIMIT 1) AS payment_id FROM editor_payouts ep JOIN projects p ON p.id=ep.project_id JOIN editor_profiles e ON e.user_id=ep.editor_id ORDER BY CASE ep.status WHEN 'pending_approval' THEN 0 WHEN 'approved' THEN 1 WHEN 'paid' THEN 2 ELSE 3 END,ep.created_at DESC LIMIT 100"),
   env.DB.prepare("SELECT o.id AS offer_id,a.id AS assignment_id,p.id AS project_id,p.public_project_code,p.title,a.editor_id,e.display_name,e.public_editor_code,o.proposed_fee_minor AS amount_minor,o.fee_currency AS currency,q.id AS quote_id,q.total_amount_minor,q.base_cost_minor,q.margin_minor,(SELECT COALESCE(SUM(pay.amount_minor),0) FROM payments pay WHERE pay.quote_id=q.id AND pay.payment_type IN ('client_advance','client_balance') AND pay.status='succeeded') AS paid_minor FROM project_offers o JOIN assignments a ON a.offer_id=o.id AND a.project_id=o.project_id AND a.editor_id=o.editor_id JOIN projects p ON p.id=o.project_id JOIN editor_profiles e ON e.user_id=a.editor_id JOIN client_quotes q ON q.project_id=p.id AND q.status='accepted' WHERE p.status='completed' AND a.status='completed' AND o.status='assigned' AND EXISTS(SELECT 1 FROM work_submissions s WHERE s.assignment_id=a.id AND s.qc_status='approved') AND (SELECT COALESCE(SUM(pay.amount_minor),0) FROM payments pay WHERE pay.quote_id=q.id AND pay.payment_type IN ('client_advance','client_balance') AND pay.status='succeeded')>=q.total_amount_minor AND q.currency=o.fee_currency AND q.base_cost_minor=o.proposed_fee_minor AND NOT EXISTS(SELECT 1 FROM editor_payouts ep WHERE ep.offer_id=o.id) AND NOT EXISTS(SELECT 1 FROM client_refund_requests cr JOIN payments pay ON pay.id=cr.payment_id WHERE pay.quote_id=q.id AND cr.status IN ('requested','under_review','approved','processing','unknown')) GROUP BY o.id ORDER BY p.updated_at DESC LIMIT 100")
  ]);
  const rows=results.map(x=>x.results||[]);
  const anomaly=rows[10]?.[0]||{};
  const reconciliation={
   payment_totals:rows[4],
   payment_breakdown:rows[5],
   webhook_events:rows[6],
   deposit_ledger:rows[7],
   editor_payouts:rows[8],
   editor_deposit_refunds:rows[9],
   eligible_editor_deposits:rows[11],
   editor_deposit_refund_queue:rows[12],
   editor_payout_queue:rows[13],
   eligible_editor_payouts:rows[14],
   anomalies:[
    {code:"succeeded_without_verified_at",label:"Successful payments missing verification timestamp",count:Number(anomaly.succeeded_without_verified_at||0),severity:"warning"},
    {code:"succeeded_without_provider_payment_id",label:"Successful payments missing provider payment ID",count:Number(anomaly.succeeded_without_provider_payment_id||0),severity:"critical"},{code:"payment_order_reservations_unlinked",label:"Payment order reservations awaiting provider reconciliation",count:Number(anomaly.payment_order_reservations_unlinked||0),severity:"critical"},
    {code:"webhook_events_without_payment",label:"Webhook events not linked to a payment",count:Number(anomaly.webhook_events_without_payment||0),severity:"warning"},
    {code:"paid_payouts_without_reference",label:"Paid editor payouts missing payment reference",count:Number(anomaly.paid_payouts_without_reference||0),severity:"critical"},
    {code:"client_refunds_without_provider_id",label:"Approved/processing client refunds missing provider refund ID",count:Number(anomaly.client_refunds_without_provider_id||0),severity:"critical"},
    {code:"editor_refunds_needing_attention",label:"Editor deposit refunds marked failed or unknown",count:Number(anomaly.editor_refunds_needing_attention||0),severity:"critical"},
    {code:"editor_refunds_without_provider_id",label:"Pending editor deposit refunds missing provider refund ID",count:Number(anomaly.editor_refunds_without_provider_id||0),severity:"warning"},
    {code:"deposit_received_without_payment",label:"Deposit received ledger entries without payment link",count:Number(anomaly.deposit_received_without_payment||0),severity:"warning"},
    {code:"processed_editor_refunds_missing_ledger",label:"Processed Editor deposit refunds missing a refund ledger entry",count:Number(anomaly.processed_editor_refunds_missing_ledger||0),severity:"critical"},
    {code:"editor_deposit_payments_missing_received_ledger",label:"Successful Editor deposit payments missing a received ledger entry",count:Number(anomaly.editor_deposit_payments_missing_received_ledger||0),severity:"critical"},
    {code:"paid_payouts_missing_payment_record",label:"Paid Editor payouts missing their payment record",count:Number(anomaly.paid_payouts_missing_payment_record||0),severity:"critical"},
    {code:"completed_projects_without_payout",label:"Completed projects missing an Editor payout record",count:Number(anomaly.completed_projects_without_payout||0),severity:"critical"}
   ],
   meta:{read_only:true,currency_totals_separate:true,amount_unit:"minor currency units",manual_deposit_refunds_supported:true,manual_editor_payouts_supported:true,provider_readiness:{provider:"razorpay",checkout:!!(env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET&&env.RAZORPAY_WEBHOOK_SECRET),refund_api:!!(env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET),webhook:!!env.RAZORPAY_WEBHOOK_SECRET}}
  };
  try{const actorUser=await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE LIMIT 1").bind(actorEmail).first();if(actorUser?.id)await log(env,actorUser.id,"finance_refund_dashboard_viewed","finance","refund_dashboard",{source:"superadmin_bridge",source_admin_id:actorId,source_role:actorRole});}catch{}
  return out({ok:true,dashboard:{status_and_currency:rows[0],currency_totals:rows[1],record_counts:rows[2][0]||{total_records:0,pending_records:0,processed_records:0,attention_records:0},priority_queue:rows[3]},reconciliation,meta:{queue_limit:10,amount_unit:"minor currency units",pending_statuses:["requested","under_review","approved","processing","unknown"],attention_statuses:["failed","unknown"],read_only:true,source:"superadmin_bridge"},note:"Read-only Global refund and payment reconciliation dashboard. Currency totals remain separate. No refund, transfer, or payment mutation is initiated."});
 }
 if(m==="POST"&&p==="/internal/superadmin/legacy-links"){
  if(env.ENVIRONMENT!=="staging"||(!env.ADMIN_SYNC_HMAC_SECRET&&!env.GLOBAL_API_SYNC_HMAC_SECRET))return bad("Super Admin legacy links bridge is not configured.",503,"legacy_links_bridge_unavailable");
  const raw=await req.text();if(raw.length>8192)return bad("Legacy link request is too large.",413,"legacy_links_payload_too_large");
  const ts=req.headers.get("x-csa-sync-timestamp")||"",nonce=req.headers.get("x-csa-sync-nonce")||"",sig=req.headers.get("x-csa-sync-signature")||"";
  const seconds=Number(ts),nowSeconds=Math.floor(Date.now()/1000);
  if(ts.length!==10||!Number.isInteger(seconds)||Math.abs(nowSeconds-seconds)>60||nonce.length<20||nonce.length>80||sig.length!==64||!nonce.split("").every(c=>/[a-f0-9-]/i.test(c))||!sig.split("").every(c=>/[a-f0-9]/i.test(c)))return bad("Invalid legacy link bridge authentication headers.",401,"legacy_links_auth_invalid");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
  const canonical="POST\n/internal/superadmin/legacy-links\n"+ts+"\n"+nonce+"\n"+bodyHash,expected=await hmacHex(env.GLOBAL_API_SYNC_HMAC_SECRET||env.ADMIN_SYNC_HMAC_SECRET,canonical);
  if(!constantTime(expected,sig))return bad("Legacy link bridge signature is invalid.",401,"legacy_links_signature_invalid");
  let b;try{b=JSON.parse(raw)}catch{return bad("Invalid legacy link request JSON.");}
  try{await env.DB.prepare("INSERT INTO admin_sync_nonces(nonce,expires_at) VALUES(?,?)").bind(nonce,nowSeconds+300).run();}
  catch{return bad("Legacy link bridge nonce was already used.",409,"legacy_links_replay");}
  const actorId=txt(b.actor_admin_id,100),actorEmail=txt(b.actor_email,254).toLowerCase(),actorRole=txt(b.actor_role,40);
  const allow=(env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!actorId||!actorEmail.includes("@")||actorRole!=="super_admin"||!allow.includes(actorEmail))return bad("Super Admin identity is not permitted.",403,"legacy_links_actor_denied");
  if(b.action==="test_bridge"){
   try{
    await callLegacyAssignmentBridge(env,{purpose:"validate-link",kind:"editor",legacy_editor_id:"csa_probe_missing_editor_2026_11_22"});
    return out({ok:false,connected:false,reason:"probe_unexpectedly_resolved"});
   }catch(error){
    const code=String(error?.message||"");
    if(code==="legacy_editor_not_active")return out({ok:true,connected:true,access_authenticated:true,hmac_verified:true,nonce_replay_protection:true,probe_result:"expected_not_found"});
    return bad("Legacy bridge connectivity test failed: "+code.slice(0,80),503,"legacy_bridge_test_failed");
   }
  }
  if(b.action==="list"){
   const rows=await env.DB.batch([
    env.DB.prepare("SELECT editor_user_id,legacy_editor_id,link_status,link_method,reviewed_at,created_at,updated_at FROM legacy_editor_identity_links ORDER BY updated_at DESC LIMIT 100"),
    env.DB.prepare("SELECT legacy_order_id,legacy_order_code,project_id,client_id,claimed_at FROM legacy_video_order_claims ORDER BY claimed_at DESC LIMIT 100"),
    env.DB.prepare("SELECT global_assignment_id,legacy_order_id,legacy_assignment_id,bridge_status,last_error_code,updated_at FROM legacy_assignment_links ORDER BY updated_at DESC LIMIT 100")
   ]);
   return out({ok:true,editor_links:rows[0].results||[],order_claims:rows[1].results||[],assignment_links:rows[2].results||[]});
  }
  if(b.action==="link_editor"){
   const editorUserId=txt(b.editor_user_id,100),legacyEditorId=txt(b.legacy_editor_id,100);
   if(!editorUserId||!legacyEditorId)return bad("Global Editor User ID and legacy Editor ID are required.");
   const editor=await env.DB.prepare("SELECT u.id,u.role,u.account_status,e.verification_status FROM users u JOIN editor_profiles e ON e.user_id=u.id WHERE u.id=?").bind(editorUserId).first();
   if(!editor||editor.role!=="editor"||editor.account_status!=="active"||editor.verification_status!=="verified")return bad("Global Editor must be active and verified before linking.",409,"global_editor_not_verified");
   let verified;try{verified=await callLegacyAssignmentBridge(env,{purpose:"validate-link",kind:"editor",legacy_editor_id:legacyEditorId});}catch{return bad("Legacy Editor ID could not be verified in the isolated Editor Portal.",409,"legacy_editor_validation_failed");}
   const conflict=await env.DB.prepare("SELECT editor_user_id,legacy_editor_id,link_status FROM legacy_editor_identity_links WHERE editor_user_id=? OR legacy_editor_id=?").bind(editorUserId,legacyEditorId).all();
   const existing=conflict.results||[];
   if(existing.some(x=>x.editor_user_id!==editorUserId||x.legacy_editor_id!==legacyEditorId))return bad("This Global Editor or legacy Editor ID is already linked to a different identity.",409,"legacy_editor_link_conflict");
   if(existing.length){
    await env.DB.prepare("UPDATE legacy_editor_identity_links SET link_status='active',link_method='admin_verified',reviewed_by_source_admin_id=?,reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),revoked_at=NULL,review_note=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE editor_user_id=?").bind(actorId,editorUserId).run();
   }else{
    await env.DB.prepare("INSERT INTO legacy_editor_identity_links(editor_user_id,legacy_editor_id,link_status,link_method,created_by_source_admin_id,reviewed_by_source_admin_id,reviewed_at) VALUES(?,?,'active','admin_verified',?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))").bind(editorUserId,legacyEditorId,actorId,actorId).run();
   }
   await log(env,null,"legacy_editor_identity_linked","legacy_editor_identity_link",editorUserId,{legacy_editor_id:verified.legacy_editor_id,actor_admin_id:actorId,actor_email:actorEmail});
   return out({ok:true,linked:true,editor_user_id:editorUserId,legacy_editor_id:verified.legacy_editor_id,link_status:"active"});
  }
  if(b.action==="claim_order"){
   const projectId=txt(b.project_id,100),legacyOrderId=txt(b.legacy_order_id,100),legacyOrderCode=txt(b.legacy_order_code,40);
   if(!projectId||!legacyOrderId||!legacyOrderCode)return bad("Global Project ID, legacy Order ID and legacy Order Code are required.");
   const project=await env.DB.prepare("SELECT id,client_id FROM projects WHERE id=?").bind(projectId).first();
   if(!project)return bad("Global project not found.",404);
   const client=await env.DB.prepare("SELECT user_id FROM client_profiles WHERE user_id=?").bind(project.client_id).first();
   if(!client)return bad("Global project client profile is incomplete.",409);
   let verified;try{verified=await callLegacyAssignmentBridge(env,{purpose:"validate-link",kind:"order",legacy_order_id:legacyOrderId,legacy_order_code:legacyOrderCode});}catch{return bad("Legacy order could not be verified or is not eligible for assignment.",409,"legacy_order_validation_failed");}
   const conflict=await env.DB.prepare("SELECT legacy_order_id,legacy_order_code,project_id FROM legacy_video_order_claims WHERE legacy_order_id=? OR project_id=? OR legacy_order_code=?").bind(legacyOrderId,projectId,legacyOrderCode).all();
   const existing=conflict.results||[];
   if(existing.some(x=>x.legacy_order_id!==legacyOrderId||x.legacy_order_code!==legacyOrderCode||x.project_id!==projectId))return bad("Legacy order or Global project is already claimed by a different mapping.",409,"legacy_order_claim_conflict");
   if(!existing.length)await env.DB.prepare("INSERT INTO legacy_video_order_claims(legacy_order_id,legacy_order_code,project_id,client_id) VALUES(?,?,?,?)").bind(legacyOrderId,legacyOrderCode,projectId,project.client_id).run();
   await log(env,null,"legacy_video_order_claimed","legacy_video_order_claim",projectId,{legacy_order_id:verified.legacy_order_id,legacy_order_code:verified.legacy_order_code,actor_admin_id:actorId,actor_email:actorEmail});
   return out({ok:true,claimed:true,project_id:projectId,legacy_order_id:verified.legacy_order_id,legacy_order_code:verified.legacy_order_code});
  }
  return bad("Unsupported legacy link action.");
 }
 if(m==="POST"&&p==="/internal/superadmin/pricing-policy"){
  // Dedicated Super Admin bridge. Never accepts Global Admin JWT/session roles.
  if(env.ENVIRONMENT!=="staging"||(!env.ADMIN_SYNC_HMAC_SECRET&&!env.GLOBAL_API_SYNC_HMAC_SECRET))return bad("Super Admin pricing bridge is not configured.",503,"pricing_bridge_unavailable");
  const raw=await req.text();
  if(raw.length>8192)return bad("Pricing request is too large.",413,"pricing_payload_too_large");
  const ts=req.headers.get("x-csa-sync-timestamp")||"",nonce=req.headers.get("x-csa-sync-nonce")||"",sig=req.headers.get("x-csa-sync-signature")||"";
  const seconds=Number(ts),nowSeconds=Math.floor(Date.now()/1000);
  if(!/^\d{10}$/.test(ts)||Math.abs(nowSeconds-seconds)>60||!/^[a-f0-9-]{20,80}$/i.test(nonce)||!/^[a-f0-9]{64}$/.test(sig))return bad("Invalid pricing bridge authentication headers.",401,"pricing_auth_invalid");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw)));
  const bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
  const canonical="POST\n/internal/superadmin/pricing-policy\n"+ts+"\n"+nonce+"\n"+bodyHash;
  const expected=await hmacHex(env.GLOBAL_API_SYNC_HMAC_SECRET||env.ADMIN_SYNC_HMAC_SECRET,canonical);
  if(!constantTime(expected,sig))return bad("Pricing bridge signature is invalid.",401,"pricing_signature_invalid");
  let b;try{b=JSON.parse(raw)}catch{return bad("Invalid pricing request JSON.");}
  try{await env.DB.prepare("INSERT INTO admin_sync_nonces(nonce,expires_at) VALUES(?,?)").bind(nonce,nowSeconds+300).run();}
  catch{return bad("Pricing bridge nonce was already used.",409,"pricing_replay");}
  if(b.action==="list"){
   const r=await env.DB.prepare("SELECT currency,margin_bps,minimum_margin_minor,client_advance_bps,status,updated_at FROM csa_pricing_policies ORDER BY currency").all();
   const history=await env.DB.prepare("SELECT id,action,entity_id,metadata_json,created_at FROM audit_logs WHERE entity_type='pricing_policy' ORDER BY created_at DESC LIMIT 50").all();
   return out({ok:true,policies:r.results||[],history:history.results||[]});
  }
  if(b.action==="upsert"){
   const currency=txt(b.currency,3).toUpperCase(),bps=b.margin_bps,min=amt(b.minimum_margin_minor??0),advance=b.client_advance_bps===undefined||b.client_advance_bps===null||b.client_advance_bps===""?null:Number(b.client_advance_bps),actor=txt(b.super_admin_id,100);
   if(!/^[A-Z]{3}$/.test(currency)||!Number.isInteger(bps)||bps<0||bps>10000||min===null||(advance!==null&&(!Number.isInteger(advance)||advance<1||advance>10000))||!actor)return bad("Valid currency, margin, minimum margin, advance percentage and Super Admin identity are required.");
   await env.DB.prepare("INSERT INTO csa_pricing_policies(currency,margin_bps,minimum_margin_minor,client_advance_bps,status,updated_by) VALUES(?,?,?,?,'active',?) ON CONFLICT(currency) DO UPDATE SET margin_bps=excluded.margin_bps,minimum_margin_minor=excluded.minimum_margin_minor,client_advance_bps=excluded.client_advance_bps,status='active',updated_by=excluded.updated_by,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(currency,bps,min,advance,actor).run();
   await log(env,null,"superadmin_pricing_policy_updated","pricing_policy",currency,{super_admin_id:actor,margin_bps:bps,minimum_margin_minor:min,client_advance_bps:advance});
   const r=await env.DB.prepare("SELECT currency,margin_bps,minimum_margin_minor,client_advance_bps,status,updated_at FROM csa_pricing_policies WHERE currency=?").bind(currency).first();
   return out({ok:true,policy:r});
  }
  return bad("Unsupported pricing action.");
 }
 if(m==="POST"&&p==="/internal/superadmin/editor-sessions"){
  if(env.ENVIRONMENT!=="staging"||(!env.ADMIN_SYNC_HMAC_SECRET&&!env.GLOBAL_API_SYNC_HMAC_SECRET))return bad("Super Admin editor session bridge is not configured.",503,"editor_session_bridge_unavailable");
  const raw=await req.text();if(raw.length>8192)return bad("Editor session request is too large.",413,"editor_session_payload_too_large");
  const ts=req.headers.get("x-csa-sync-timestamp")||"",nonce=req.headers.get("x-csa-sync-nonce")||"",sig=req.headers.get("x-csa-sync-signature")||"",seconds=Number(ts),nowSeconds=Math.floor(Date.now()/1000);
  if(!/^\d{10}$/.test(ts)||Math.abs(nowSeconds-seconds)>60||!/^[a-f0-9-]{20,80}$/i.test(nonce)||!/^[a-f0-9]{64}$/.test(sig))return bad("Invalid editor session bridge authentication headers.",401,"editor_session_auth_invalid");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
  const canonical="POST\n/internal/superadmin/editor-sessions\n"+ts+"\n"+nonce+"\n"+bodyHash,expected=await hmacHex(env.GLOBAL_API_SYNC_HMAC_SECRET||env.ADMIN_SYNC_HMAC_SECRET,canonical);
  if(!constantTime(expected,sig))return bad("Editor session bridge signature is invalid.",401,"editor_session_signature_invalid");
  let body;try{body=JSON.parse(raw)}catch{return bad("Invalid editor session request JSON.");}
  const actorId=txt(body?.actor_admin_id,100),actorEmail=txt(body?.actor_email,254).toLowerCase(),actorRole=txt(body?.actor_role,40),editorId=txt(body?.editor_id,100),action=txt(body?.action,20),allow=(env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!actorId||!actorEmail||actorRole!=="super_admin"||!allow.includes(actorEmail))return bad("Super Admin identity is not permitted.",403,"editor_session_actor_denied");
  if(!editorId||!["list","revoke_one","revoke_all"].includes(action))return bad("Editor ID and a supported session action are required.");
  try{await env.DB.prepare("INSERT INTO admin_sync_nonces(nonce,expires_at) VALUES(?,?)").bind(nonce,nowSeconds+300).run();}catch{return bad("Editor session bridge nonce was already used.",409,"editor_session_replay");}
  const target=await env.DB.prepare("SELECT id,role FROM users WHERE id=?").bind(editorId).first();if(!target||target.role!=="editor")return bad("Editor account not found.",404,"editor_not_found");
  if(action==="list"){
   const rows=await env.DB.prepare("SELECT created_at,expires_at FROM editor_sessions WHERE user_id=? AND expires_at>? ORDER BY created_at DESC LIMIT 50").bind(editorId,new Date().toISOString()).all();
   const sessions=(rows.results||[]).map(x=>({session_ref:btoa(x.created_at+"\n"+x.expires_at).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_"),created_at:x.created_at,expires_at:x.expires_at}));
   return out({ok:true,editor_id:editorId,active_sessions:sessions.length,sessions});
  }
  let actorUser=null;try{actorUser=await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE LIMIT 1").bind(actorEmail).first();}catch{}
  if(action==="revoke_one"){
   const ref=txt(body.session_ref,300);if(!ref)return bad("Session reference is required.");
   let decoded;try{decoded=atob(ref.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-ref.length%4)%4));}catch{return bad("Invalid session reference.");}
   const parts=decoded.split("\n");if(parts.length!==2||!parts[0]||!parts[1])return bad("Invalid session reference.");
   const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM editor_sessions WHERE user_id=? AND created_at=? AND expires_at=? AND expires_at>?").bind(editorId,parts[0],parts[1],new Date().toISOString()).first();
   if(Number(count?.n||0)!==1)return bad(Number(count?.n||0)>1?"Session reference is ambiguous.":"Session is no longer active.",409,"session_not_unique");
   await env.DB.prepare("DELETE FROM editor_sessions WHERE user_id=? AND created_at=? AND expires_at=?").bind(editorId,parts[0],parts[1]).run();
   await log(env,actorUser?.id||null,"superadmin_editor_session_revoked","editor",editorId,{scope:"single_session",source_admin_id:actorId});
   return out({ok:true,revoked:true});
  }
  const result=await env.DB.prepare("DELETE FROM editor_sessions WHERE user_id=?").bind(editorId).run(),revoked=Number(result.meta?.changes||0);
  await log(env,actorUser?.id||null,"superadmin_editor_sessions_force_revoked","editor",editorId,{revoked_sessions:revoked,source_admin_id:actorId});
  return out({ok:true,revoked_sessions:revoked});
 }
 if(m==="GET"&&p==="/health"){
  const requiredTables=["users","client_profiles","projects","project_files","payments","editor_profiles","editor_portfolio_videos","editor_kyc_documents","project_tenders","csa_pricing_policies","notifications","notification_preferences","client_refund_requests","countries","country_legal_reviews","country_legal_evidence","regional_admins","regional_admin_permissions","regional_admin_permission_catalog","regional_admin_audit_logs","editor_payouts","assignments","work_submissions","project_status_history","client_quotes","messages","finance_bridge_audit_logs"];
  const requiredViews=["v_tender_country_scope"];
  const requiredColumns={
   legacy_editor_identity_links:["created_by_source_admin_id","reviewed_by_source_admin_id"],
   projects:["client_approved_at","client_approved_by"],
   client_refund_requests:["reviewed_by_source_admin_id"],
   editor_deposit_refunds:["requested_by_source_admin_id","processed_by_source_admin_id","settlement_reference","processed_at"]
  };
  let d1Connected=false,schemaReady=false,missingTables=requiredTables,missingViews=requiredViews,missingColumns=[];
  try{
   const row=await env.DB.prepare("SELECT 1 AS ok").first();
   d1Connected=row?.ok===1;
   if(d1Connected){
    const rows=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ("+requiredTables.map(()=>" ? ").join(",")+")").bind(...requiredTables).all();
    const found=new Set((rows?.results||[]).map(x=>x.name));
    missingTables=requiredTables.filter(name=>!found.has(name));
    const viewRows=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='view' AND name IN ("+requiredViews.map(()=>" ? ").join(",")+")").bind(...requiredViews).all();
    const foundViews=new Set((viewRows?.results||[]).map(x=>x.name));
    missingViews=requiredViews.filter(name=>!foundViews.has(name));
    for(const [table,columns] of Object.entries(requiredColumns)){
     const result=await env.DB.prepare("SELECT name FROM pragma_table_info(?)").bind(table).all();
     const present=new Set((result?.results||[]).map(x=>x.name));
     for(const column of columns)if(!present.has(column))missingColumns.push(table+"."+column);
    }
    schemaReady=missingTables.length===0&&missingViews.length===0&&missingColumns.length===0;
   }
  }catch{}
  const healthy=d1Connected&&schemaReady;
  return out({ok:true,service:"CSA Global API",status:healthy?"healthy":"degraded",d1_connected:d1Connected,schema_ready:schemaReady,missing_tables:missingTables,missing_views:missingViews,missing_columns:missingColumns,google_login:!!env.GOOGLE_CLIENT_ID,razorpay_checkout:!!(env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET&&env.RAZORPAY_WEBHOOK_SECRET),mode:env.ENVIRONMENT||"staging"});
}
 if(m==="GET"&&p==="/v1/config")return out({ok:true,google_client_id:env.GOOGLE_CLIENT_ID||null,razorpay_key_id:env.RAZORPAY_KEY_ID||null,environment:env.ENVIRONMENT||"staging"});
 if(m==="POST"&&p==="/v1/auth/editor-password"){
 const b=await req.json(),username=txt(b.username,80).toUpperCase(),password=typeof b.password==="string"?b.password:"";if(!username||!password||password.length>256)return bad("CSA Editor ID and password are required.");
 const row=await env.DB.prepare("SELECT c.user_id,c.password_salt,c.password_hash,c.failed_attempts,c.locked_until,c.must_change_password,u.email,u.account_status,e.verification_status FROM editor_credentials c JOIN users u ON u.id=c.user_id JOIN editor_profiles e ON e.user_id=u.id WHERE c.username=? COLLATE NOCASE").bind(username).first();if(!row)return bad("Invalid CSA Editor ID or password.",401,"credentials_invalid");if(row.locked_until&&row.locked_until>new Date().toISOString()){await log(env,row.user_id,"editor_login_blocked","editor",row.user_id,{reason:"account_locked"});return bad("Login temporarily locked.",429,"login_locked");}
 const km=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]),bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:Uint8Array.from(atob(row.password_salt),c=>c.charCodeAt(0)),iterations:310000},km,256),actual=[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");
 if(!constantTime(actual,row.password_hash)){const fails=Number(row.failed_attempts||0)+1,lock=fails>=5?new Date(Date.now()+900000).toISOString():null;await env.DB.prepare("UPDATE editor_credentials SET failed_attempts=?,locked_until=? WHERE user_id=?").bind(fails,lock,row.user_id).run();await log(env,row.user_id,"editor_login_failed","editor",row.user_id,{failed_attempts:fails,locked:!!lock});return bad("Invalid CSA Editor ID or password.",401,"credentials_invalid");}
 if(row.account_status!=="active"||row.verification_status!=="verified")return bad("Your profile is not yet activated by CSA.",403,"editor_not_activated");
  const bytes=crypto.getRandomValues(new Uint8Array(32)),token=[...bytes].map(x=>x.toString(16).padStart(2,"0")).join(""),th=await hmacHex("csa-editor-session-v1",token),expires=new Date(Date.now()+43200000).toISOString();
 await env.DB.batch([env.DB.prepare("UPDATE editor_credentials SET failed_attempts=0,locked_until=NULL WHERE user_id=?").bind(row.user_id),env.DB.prepare("INSERT INTO editor_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(th,row.user_id,expires)]);
 return out({ok:true,token,user:{id:row.user_id,role:"editor",status:"active",email:row.email,must_change_password:!!row.must_change_password},expires_at:expires});
 }
 if(m==="POST"&&p==="/v1/editor/password/change"){
 const a=await user(req,env,["editor"]),b=await req.json(),password=typeof b.new_password==="string"?b.new_password:"";if(password.length<12||password.length>128||!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/[0-9]/.test(password)||!/[^A-Za-z0-9]/.test(password))return bad("New password must be 12 to 128 characters and include uppercase, lowercase, number and symbol.");
 const auth=req.headers.get("Authorization")||"",bearer=auth.toLowerCase().startsWith("bearer ")?auth.slice(7).trim():"";if(!bearer)return bad("Editor session token is required.",401,"session_required");
 const sessionHash=await hmacHex("csa-editor-session-v1",bearer),salt=crypto.getRandomValues(new Uint8Array(16)),km=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]),bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:310000},km,256),salt64=btoa(String.fromCharCode(...salt)),hash=[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");
 const changed=await env.DB.batch([env.DB.prepare("UPDATE editor_credentials SET password_salt=?,password_hash=?,must_change_password=0,failed_attempts=0,locked_until=NULL WHERE user_id=?").bind(salt64,hash,a.id),env.DB.prepare("DELETE FROM editor_sessions WHERE user_id=? AND token_hash<>?").bind(a.id,sessionHash)]);
 if(!changed[0].meta?.changes)return bad("Editor credentials could not be updated. Refresh and retry.",409,"password_change_conflict");
 const revoked=Number(changed[1].meta?.changes||0);await log(env,a.id,"editor_password_changed","editor",a.id,{forced_change:true,other_sessions_revoked:revoked});return out({ok:true,password_changed:true,other_sessions_revoked:revoked});
 }
 if(m==="POST"&&p==="/v1/auth/editor-logout"){
  const a=await user(req,env,["editor"]),auth=req.headers.get("Authorization")||"",bearer=auth.toLowerCase().startsWith("bearer ")?auth.slice(7).trim():"";
  if(!bearer)return bad("Editor session token is required.",401,"session_required");
  const th=await hmacHex("csa-editor-session-v1",bearer),r=await env.DB.prepare("DELETE FROM editor_sessions WHERE token_hash=? AND user_id=?").bind(th,a.id).run();
  if(!r.meta?.changes)return bad("Session is already revoked or expired.",401,"session_not_active");
  await log(env,a.id,"editor_logout","editor",a.id,{scope:"current_session"});
  return out({ok:true,logged_out:true});
 }
 if(m==="POST"&&p==="/v1/auth/editor-logout-all"){
  const a=await user(req,env,["editor"]),r=await env.DB.prepare("DELETE FROM editor_sessions WHERE user_id=?").bind(a.id).run(),revoked=Number(r.meta?.changes||0);
  await log(env,a.id,"editor_logout_all","editor",a.id,{revoked_sessions:revoked});
  return out({ok:true,logged_out:true,revoked_sessions:revoked});
 }
 if(m==="POST"&&p==="/v1/auth/google"){
  const b=await req.json(),role=b.role,credential=txt(b.credential,10000),nonce=txt(b.nonce,200);
  if(!credential||!nonce||!["client","editor","admin"].includes(role))return bad("Google credential, login nonce and account type are required.");
  const c=await claims(new Request(req.url,{headers:{Authorization:"Bearer "+credential}}),env);
  if(c.nonce!==nonce)return bad("Google login nonce validation failed. Please retry sign-in.",401,"nonce_invalid");
  // A Google email allowlist alone must never create an administrator account.
  // Only a server-synchronized, active Super Admin invitation grants Global admin access.
  const adminAuthorization=role==="admin"?await env.DB.prepare("SELECT email,status FROM global_admin_authorizations WHERE email=? COLLATE NOCASE AND status='active'").bind(c.email).first():null;
  if(role==="admin"&&!adminAuthorization)return bad("This Google account has not been invited by the CSA Super Admin.",403,"admin_invitation_required");
  const old=await env.DB.prepare("SELECT id,role,account_status,email FROM users WHERE auth_subject=?").bind(c.sub).first();
  if(old){
   if(old.role!==role)return bad("This Google account is already registered under a different account type. Please use the existing account type.",409,"role_conflict");
   if(role==="editor"){const k=await env.DB.prepare("SELECT status,review_note FROM editor_kyc_documents WHERE editor_id=? ORDER BY created_at DESC LIMIT 1").bind(old.id).first();return out({ok:true,user_id:old.id,role:old.role,status:old.account_status,email:old.email,existing_editor:true,kyc_status:k?.status||"not_submitted",kyc_review_note:k?.review_note||null});}
   return out({ok:true,user_id:old.id,role:old.role,status:old.account_status,email:old.email});
  }
  const byEmail=await env.DB.prepare("SELECT id,role,auth_subject FROM users WHERE email=? COLLATE NOCASE").bind(c.email).first();
  if(byEmail)return bad("This email already has an account. Contact CSA support to securely link Google sign-in.",409,"email_exists");
  const profile=b.profile||{},name=txt(profile.display_name,120)||txt(c.name,120)||txt(c.email,254).split("@")[0],newId=uid("usr");
  if(role==="admin"){
   // Re-check immediately before creating the Global admin identity.
   const stillAuthorized=await env.DB.prepare("SELECT 1 AS ok FROM global_admin_authorizations WHERE email=? COLLATE NOCASE AND status='active'").bind(c.email).first();
   if(!stillAuthorized)return bad("CSA Super Admin authorization is no longer active.",403,"admin_authorization_revoked");
   await env.DB.prepare("INSERT INTO users(id,auth_subject,role,email,email_verified_at,account_status) VALUES(?,?, 'admin',?,?, 'active')").bind(newId,c.sub,c.email,new Date().toISOString()).run();
  }else if(role==="client"){
   await env.DB.prepare("INSERT INTO users(id,auth_subject,role,email,email_verified_at,account_status,country_code) VALUES(?,?, 'client',?,?, 'active',NULL)").bind(newId,c.sub,c.email,new Date().toISOString()).run();
   await env.DB.prepare("INSERT INTO client_profiles(user_id,display_name,company_name,country,timezone,preferred_language) VALUES(?,?,?,?,?,?)").bind(newId,name,txt(profile.company_name,160)||null,txt(profile.country,100)||null,txt(profile.timezone,80)||null,txt(profile.language,40)||"English").run();
  }else{
   const country=txt(profile.country,100),legalName=txt(profile.legal_name,160),skills=Array.isArray(profile.specializations)?profile.specializations.map(x=>txt(x,80)).filter(Boolean).slice(0,20):[];
   if(!legalName||!country||!skills.length)return bad("Legal name, country and at least one specialization are required.");
   await env.DB.prepare("INSERT INTO users(id,auth_subject,role,email,email_verified_at,account_status,country_code) VALUES(?,?, 'editor',?,?, 'pending',NULL)").bind(newId,c.sub,c.email,new Date().toISOString()).run();
   await env.DB.prepare("INSERT INTO editor_profiles(user_id,public_editor_code,display_name,legal_name,country,country_code,state,district,city,village,postal_code,address_line,languages_json,experience_level,software_json,specializations_json,portfolio_url,sample_url,availability,bio) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(newId,"CSA-ED-"+crypto.randomUUID().slice(0,8).toUpperCase(),name,legalName,country,txt(profile.country_code,2).toUpperCase()||null,txt(profile.state,120)||null,txt(profile.district,120)||null,txt(profile.city,120)||null,txt(profile.village,120)||null,txt(profile.postal_code,20)||null,txt(profile.address_line,240)||null,JSON.stringify(Array.isArray(profile.languages)?profile.languages:[]),txt(profile.experience_level,40)||null,JSON.stringify(Array.isArray(profile.software)?profile.software:[]),JSON.stringify(skills),null,null,txt(profile.availability,40)||"project-based",txt(profile.bio,2000)||null).run();
  }
  await log(env,newId,"google_account_registered",role,newId,{email_domain:c.email.split("@")[1]});
  return out({ok:true,user_id:newId,role,status:role==="editor"?"pending":"active",email:c.email},201);
 }
 if(m==="POST"&&p==="/v1/onboarding/editor"){
  const c=await claims(req,env),b=await req.json(),name=txt(b.display_name,120),legalName=txt(b.legal_name,160),country=txt(b.country,100);
  if(!name||!legalName||!country||!Array.isArray(b.specializations)||!b.specializations.length)return bad("Display name, legal name, country and specializations are required.");
  const idu=uid("usr");
  await env.DB.prepare("INSERT INTO users(id,auth_subject,role,email,email_verified_at,account_status,country_code) VALUES(?,?, 'editor',?,?, 'pending',NULL)").bind(idu,c.sub,c.email,new Date().toISOString()).run();
  await env.DB.prepare("INSERT INTO editor_profiles(user_id,public_editor_code,display_name,legal_name,country,country_code,state,district,city,village,postal_code,address_line,languages_json,experience_level,software_json,specializations_json,portfolio_url,sample_url,availability,bio) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(idu,"CSA-ED-"+crypto.randomUUID().slice(0,8).toUpperCase(),name,legalName,country,txt(b.country_code,2).toUpperCase()||null,txt(b.state,120)||null,txt(b.district,120)||null,txt(b.city,120)||null,txt(b.village,120)||null,txt(b.postal_code,20)||null,txt(b.address_line,240)||null,JSON.stringify(b.languages||[]),txt(b.experience_level,40)||null,JSON.stringify(b.software||[]),JSON.stringify(b.specializations),null,null,txt(b.availability,40)||"project-based",txt(b.bio,2000)||null).run();
  await log(env,idu,"editor_registration_submitted","editor",idu);
  return out({ok:true,status:"pending_verification",message:"Registration is free. No deposit is charged until an editor chooses to accept a project offer."},201);
 }

 if(m==="POST"&&p==="/v1/editor/kyc-document"){
  if(!env.MEDIA)return bad("Private KYC storage is not configured.",503);
  const identity=await claims(req,env),editor=await env.DB.prepare("SELECT u.id,u.role,u.account_status FROM users u JOIN editor_profiles e ON e.user_id=u.id WHERE u.auth_subject=? AND u.email=? COLLATE NOCASE").bind(identity.sub,identity.email).first();
  if(!editor||editor.role!=="editor"||!["pending","active"].includes(editor.account_status))return bad("An eligible editor registration is required.",403);
  const docType=txt(req.headers.get("x-csa-kyc-document-type"),40).toLowerCase(),consent=req.headers.get("x-csa-kyc-consent")==="true",consentVersion=txt(req.headers.get("x-csa-kyc-consent-version"),20),mime=(req.headers.get("content-type")||"").split(";")[0].toLowerCase(),declared=Number(req.headers.get("content-length")||0);
  if(!["passport","national_id","pan","voter_id","driving_licence","aadhaar","residence_permit","tax_id","other_government_id"].includes(docType)||!consent||consentVersion!=="1.0")return bad("Select an accepted government ID type and accept the current KYC privacy notice.");
  if(!["application/pdf","image/jpeg","image/png"].includes(mime))return bad("KYC document must be a PDF, JPG or PNG.",415);
  if(!Number.isSafeInteger(declared)||declared<1||declared>10*1024*1024)return bad("KYC document must be between 1 byte and 10 MB.",413);
  const pending=await env.DB.prepare("SELECT id FROM editor_kyc_documents WHERE editor_id=? AND status IN ('pending','in_review')").bind(editor.id).first();
  if(pending)return bad("A KYC document is already awaiting review. Contact CSA if you need to replace it.",409);
  const bytes=await req.arrayBuffer();if(bytes.byteLength!==declared)return bad("Uploaded file size does not match Content-Length.");
  const head=new Uint8Array(bytes.slice(0,12));
  const valid=mime==="application/pdf"?String.fromCharCode(...head.slice(0,5))==="%PDF-":mime==="image/jpeg"?head[0]===0xff&&head[1]===0xd8&&head[2]===0xff:head.length>=8&&head[0]===0x89&&String.fromCharCode(...head.slice(1,4))==="PNG";
  if(!valid)return bad("The document file signature does not match its selected type.",415);
  const id=uid("kyc"),key="private-kyc/"+editor.id+"/"+id+(mime==="application/pdf"?".pdf":mime==="image/png"?".png":".jpg");
  await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:mime,cacheControl:"private, no-store"}});
  try{await env.DB.prepare("INSERT INTO editor_kyc_documents(id,editor_id,document_type,r2_object_key,mime_type,size_bytes,status,consent_version,consented_at) VALUES(?,?,?,?,?,?,'pending',?,?)").bind(id,editor.id,docType,key,mime,bytes.byteLength,consentVersion,new Date().toISOString()).run();await log(env,editor.id,"editor_kyc_document_submitted","editor_kyc",id,{document_type:docType,mime_type:mime,size_bytes:bytes.byteLength});}
  catch(e){await env.MEDIA.delete(key);throw e;}
  return out({ok:true,status:"pending_review",message:"KYC document submitted securely for CSA review."},201);
 }
 if(m==="POST"&&p==="/v1/editor/portfolio-videos"){
  if(!env.MEDIA)return bad("Private media storage is not configured.",503);
  const c=await claims(req,env),editor=await env.DB.prepare("SELECT u.id,u.role,u.account_status,e.verification_status FROM users u JOIN editor_profiles e ON e.user_id=u.id WHERE u.auth_subject=? AND u.email=? COLLATE NOCASE").bind(c.sub,c.email).first();
  if(!editor||editor.role!=="editor"||!["pending","active"].includes(editor.account_status)||!["pending","in_review","verified"].includes(editor.verification_status))return bad("An eligible editor registration is required.",403);
  const title=txt(req.headers.get("x-csa-video-title"),120),description=txt(req.headers.get("x-csa-video-description"),1200),category=txt(req.headers.get("x-csa-video-category"),80),mime=(req.headers.get("content-type")||"").split(";")[0].toLowerCase(),rights=req.headers.get("x-csa-video-rights-confirmed")==="true",terms=txt(req.headers.get("x-csa-terms-version"),20),declared=Number(req.headers.get("content-length")||0);
  if(!title||!description||!category||!rights||terms!=="1.0")return bad("Video details, rights confirmation and current terms acceptance are required.");
  if(!["video/mp4","video/quicktime"].includes(mime))return bad("Only MP4 and MOV videos are accepted.",415);
  if(!Number.isSafeInteger(declared)||declared<1||declared>80*1024*1024)return bad("Each portfolio video must be between 1 byte and 80 MB.",413);
  const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM editor_portfolio_videos WHERE editor_id=?").bind(editor.id).first();
  if(Number(count?.n||0)>=3)return bad("A maximum of 3 portfolio videos is allowed.",409);
  const bytes=await req.arrayBuffer();if(bytes.byteLength!==declared)return bad("Uploaded file size does not match Content-Length.",400);
  const head=new Uint8Array(bytes.slice(0,12));if(head.length<8||String.fromCharCode(...head.slice(4,8))!=="ftyp")return bad("The uploaded file does not have a valid MP4/MOV container signature.",415);
  const id=uid("pvid"),key="editor-portfolio/"+editor.id+"/"+id+(mime==="video/quicktime"?".mov":".mp4");
  await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:mime,cacheControl:"private, no-store"}});
  try{await env.DB.prepare("INSERT INTO editor_portfolio_videos(id,editor_id,title,description,category,r2_object_key,mime_type,size_bytes,rights_confirmed,terms_version,terms_accepted_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)").bind(id,editor.id,title,description,category,key,mime,bytes.byteLength,terms,new Date().toISOString()).run();await log(env,editor.id,"editor_portfolio_video_uploaded","editor_portfolio_video",id,{category,mime_type:mime,size_bytes:bytes.byteLength,terms_version:terms});}
  catch(e){await env.MEDIA.delete(key);throw e;}
  return out({ok:true,video_id:id,review_status:"pending"},201);
 }
 const portfolioPreview=p.match(/^\/v1\/admin\/editor-portfolio-videos\/([\w-]+)\/preview$/);
 if(m==="GET"&&portfolioPreview){
  const a=await user(req,env,["admin"]),video=await env.DB.prepare("SELECT r2_object_key,mime_type,title,editor_id FROM editor_portfolio_videos WHERE id=?").bind(portfolioPreview[1]).first();
  if(!video)return bad("Portfolio video not found.",404);
  if(!await globalEditorDepartmentAllowed(env,a,video.editor_id))return bad("This Editor belongs to a department outside your access.",403,"department_scope_denied");
  const object=await env.MEDIA.get(video.r2_object_key);if(!object)return bad("Portfolio video is missing from private storage.",404);
  await log(env,a.id,"editor_portfolio_video_previewed","editor_portfolio_video",portfolioPreview[1],{mime_type:video.mime_type});
  return new Response(object.body,{headers:{"content-type":video.mime_type,"content-disposition":"inline","cache-control":"private, no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; sandbox"}});
 }
 if(m==="GET"&&p==="/v1/admin/editor-portfolio-videos"){
  const a=await user(req,env,["admin"]),status=txt(u.searchParams.get("status"),20)||"pending";
  if(!["pending","approved","rejected","all"].includes(status))return bad("Invalid review status.");
  const query=env.DB.prepare("SELECT v.id,v.editor_id,e.display_name,e.country,v.title,v.description,v.category,v.mime_type,v.size_bytes,v.review_status,v.client_visible,v.terms_version,v.terms_accepted_at,v.created_at FROM editor_portfolio_videos v JOIN editor_profiles e ON e.user_id=v.editor_id WHERE (?='all' OR v.review_status=?) AND (?='super_admin' OR e.department_id IN (SELECT da.department_id FROM global_admin_department_access da JOIN global_departments gd ON gd.id=da.department_id AND gd.status='active' WHERE da.source_admin_id=?)) ORDER BY v.created_at DESC LIMIT 200");
  const rows=await query.bind(status,status,a.source_role||"",a.source_admin_id||"").all();
  return out({ok:true,videos:rows.results||[]});
 }
 const portfolioReview=p.match(/^\/v1\/admin\/editor-portfolio-videos\/([\w-]+)\/review$/);
 if(m==="POST"&&portfolioReview){
  const a=await user(req,env,["admin"]),b=await req.json(),status=txt(b.status,20),note=txt(b.note,1000);
  if(!["approved","rejected"].includes(status))return bad("Review status must be approved or rejected.");
  const video=await env.DB.prepare("SELECT id,review_status,editor_id FROM editor_portfolio_videos WHERE id=?").bind(portfolioReview[1]).first();
  if(!video)return bad("Portfolio video not found.",404);
  if(!await globalEditorDepartmentAllowed(env,a,video.editor_id))return bad("This Editor belongs to a department outside your access.",403,"department_scope_denied");
  const updated=await env.DB.prepare("UPDATE editor_portfolio_videos SET review_status=?,client_visible=?,reviewed_by=?,reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),review_note=? WHERE id=? AND review_status=?").bind(status,status==="approved"?1:0,a.id,note||null,video.id,video.review_status).run();if(!updated.meta?.changes)return bad("This portfolio video was updated by another reviewer. Refresh the queue.",409,"portfolio_review_conflict");
  await log(env,a.id,"editor_portfolio_video_reviewed","editor_portfolio_video",video.id,{status,note});
  return out({ok:true,status,client_visible:status==="approved"});
 }
 if(m==="POST"&&p==="/v1/onboarding/client"){
  const c=await claims(req,env),b=await req.json(),name=txt(b.display_name,120);if(!name)return bad("Name is required.");
  const idu=uid("usr");
  await env.DB.prepare("INSERT INTO users(id,auth_subject,role,email,email_verified_at,account_status,country_code) VALUES(?,?, 'client',?,?, 'active',NULL)").bind(idu,c.sub,c.email,new Date().toISOString()).run();
  await env.DB.prepare("INSERT INTO client_profiles(user_id,display_name,company_name,country,timezone,preferred_language) VALUES(?,?,?,?,?,?)").bind(idu,name,txt(b.company_name,160)||null,txt(b.country,100)||null,txt(b.timezone,80)||null,txt(b.language,40)||null).run();
  return out({ok:true,status:"active"},201);
 }

 if(m==="GET"&&p==="/v1/client/editor-portfolio-videos"){
  const a=await user(req,env,["client"]);
  const rows=await env.DB.prepare("SELECT v.id,v.title,v.description,v.category,v.mime_type FROM editor_portfolio_videos v JOIN editor_profiles e ON e.user_id=v.editor_id JOIN users u ON u.id=v.editor_id WHERE v.review_status='approved' AND v.client_visible=1 AND e.verification_status='verified' AND u.account_status='active' AND (SELECT k.status FROM editor_kyc_documents k WHERE k.editor_id=v.editor_id ORDER BY k.created_at DESC,k.id DESC LIMIT 1)='verified' ORDER BY v.reviewed_at DESC,v.created_at DESC LIMIT 100").all();
  return out({ok:true,videos:rows.results||[]});
 }
 const clientPortfolioStream=p.match(/^\/v1\/client\/editor-portfolio-videos\/([\w-]+)\/stream$/);
 if(m==="GET"&&clientPortfolioStream){
  const a=await user(req,env,["client"]),video=await env.DB.prepare("SELECT v.r2_object_key,v.mime_type FROM editor_portfolio_videos v JOIN editor_profiles e ON e.user_id=v.editor_id JOIN users u ON u.id=v.editor_id WHERE v.id=? AND v.review_status='approved' AND v.client_visible=1 AND e.verification_status='verified' AND u.account_status='active' AND (SELECT k.status FROM editor_kyc_documents k WHERE k.editor_id=v.editor_id ORDER BY k.created_at DESC,k.id DESC LIMIT 1)='verified'").bind(clientPortfolioStream[1]).first();
  if(!video)return bad("Showcase video not found.",404);
  const object=await env.MEDIA.get(video.r2_object_key);if(!object)return bad("Showcase video is temporarily unavailable.",404);
  return new Response(object.body,{headers:{"content-type":video.mime_type,"content-disposition":"inline","cache-control":"private, no-store","x-content-type-options":"nosniff"}});
 }
 if(m==="POST"&&p==="/v1/client/legacy-video-orders/claim"){
  const a=await user(req,env,["client"]);
  if(!env.LEGACY_VIDEO_DB)return bad("Legacy order claim is not configured in this environment.",503);
  const b=await req.json(),code=txt(b.order_code,40).toUpperCase(),accessToken=txt(b.access_token,160);
  if(!/^CSA-VE-[A-F0-9]{8}$/.test(code)||accessToken.length<32||accessToken.length>128)return bad("Enter the original Video Editing Order ID and its access token.");
  const legacy=await env.LEGACY_VIDEO_DB.prepare("SELECT id,order_code,customer_name,customer_email,customer_phone,country,service_package,project_type,video_duration,aspect_ratio,deadline,instructions,quoted_amount_paise,project_budget_paise,currency,payment_status,order_status,customer_access_hash,created_at,updated_at,is_draft FROM video_editing_orders WHERE order_code=? AND is_draft=0").bind(code).first();
  const digestBytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(accessToken)));
  const suppliedHash=[...digestBytes].map(x=>x.toString(16).padStart(2,"0")).join("");
  if(!legacy||!legacy.customer_access_hash||!constantTime(suppliedHash,legacy.customer_access_hash))return bad("Order ID or access token is invalid. Check the original details and try again.",401,"legacy_claim_invalid");
  const existing=await env.DB.prepare("SELECT project_id,client_id FROM legacy_video_order_claims WHERE legacy_order_id=? OR legacy_order_code=?").bind(legacy.id,code).first();
  if(existing){
   if(existing.client_id!==a.id)return bad("This legacy order has already been linked to another CSA Global account. Contact CSA Support for ownership review.",409,"legacy_order_already_claimed");
   const project=await env.DB.prepare("SELECT public_project_code FROM projects WHERE id=?").bind(existing.project_id).first();
   return out({ok:true,already_claimed:true,project_id:existing.project_id,project_code:project?.public_project_code||code});
  }
  const amount=Number(legacy.quoted_amount_paise||legacy.project_budget_paise||0),currency=txt(legacy.currency,3).toUpperCase()||"INR";
  const rawStatus=txt(legacy.order_status,100),payStatus=txt(legacy.payment_status,60)||"quote_pending";
  const status=/draft|awaiting.payment/i.test(rawStatus)?"quotation_pending":/completed|delivered/i.test(rawStatus)?"completed":/progress|editing/i.test(rawStatus)?"in_progress":/cancel/i.test(rawStatus)?"cancelled":"submitted";
  const title=(txt(legacy.service_package,100)||"Video Editing")+" — "+(txt(legacy.project_type,100)||"Legacy order");
  const requirements={communication_language:"Not provided",source_language:"Not provided",output_language:"Not provided",subtitle_languages:"",client_country:txt(legacy.country,100)||"Not provided",client_region:"",client_city:"Not provided",project_mode:"remote",project_location:"",client_timezone:"Asia/Kolkata",contact_name:txt(legacy.customer_name,100),contact_phone:txt(legacy.customer_phone,30),content_style:txt(legacy.project_type,100)||"Not provided",dialect:"",service_package:txt(legacy.service_package,100),project_type:txt(legacy.project_type,120),raw_footage_duration:txt(legacy.video_duration,80),legacy_order_code:code};
  const projectId=uid("prj"),files=await env.LEGACY_VIDEO_DB.prepare("SELECT id,object_key,original_filename,content_type,file_size_bytes,file_role,created_at FROM video_editing_files WHERE order_id=? AND upload_state='complete' ORDER BY created_at").bind(legacy.id).all();
  const history=await env.LEGACY_VIDEO_DB.prepare("SELECT id,old_status,new_status,note,changed_by,created_at FROM video_editing_status_history WHERE order_id=? ORDER BY created_at").bind(legacy.id).all();
  const statements=[
   env.DB.prepare("INSERT INTO projects(id,public_project_code,client_id,title,category,brief,raw_footage_minutes,aspect_ratio,requirements_json,budget_amount_minor,budget_currency,budget_type,preferred_deadline,priority,revisions_included,status,client_visible_status,legacy_payment_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?, 'normal',2,?,?,?,?,?)").bind(projectId,code,a.id,title,"Video Editing",txt(legacy.instructions,12000)||"Imported legacy Video Editing request.",null,txt(legacy.aspect_ratio,20)||null,JSON.stringify(requirements),amount>0?amount:null,currency,amount>0?"fixed":"recommend",txt(legacy.deadline,40)||null,status,status,payStatus,legacy.created_at||new Date().toISOString(),legacy.updated_at||new Date().toISOString()),
   env.DB.prepare("INSERT INTO legacy_video_order_claims(legacy_order_id,legacy_order_code,project_id,client_id) VALUES(?,?,?,?)").bind(legacy.id,code,projectId,a.id),
   env.DB.prepare("INSERT INTO project_status_history(id,project_id,old_status,new_status,note,changed_by,source_system,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(uid("hist"),projectId,null,status,"Legacy order claimed into CSA Global. Original status: "+rawStatus,"client","legacy_video",legacy.created_at||new Date().toISOString())
  ];
  for(const f of files.results||[])statements.push(env.DB.prepare("INSERT INTO project_files(id,project_id,uploaded_by,r2_object_key,original_filename,mime_type,size_bytes,access_scope,created_at) VALUES(?,?,?,?,?,?,?,'client_and_admin',?)").bind(uid("file"),projectId,a.id,"legacyvideo/"+f.object_key,f.original_filename,f.content_type||"application/octet-stream",Number(f.file_size_bytes||0),f.created_at||legacy.created_at||new Date().toISOString()));
  for(const h of history.results||[])statements.push(env.DB.prepare("INSERT INTO project_status_history(id,project_id,old_status,new_status,note,changed_by,source_system,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(uid("hist"),projectId,h.old_status,h.new_status,h.note||"",txt(h.changed_by,40)||"legacy_system","legacy_video",h.created_at||legacy.created_at||new Date().toISOString()));
  try{await env.DB.batch(statements);}catch(e){
   const race=await env.DB.prepare("SELECT project_id,client_id FROM legacy_video_order_claims WHERE legacy_order_id=? OR legacy_order_code=?").bind(legacy.id,code).first();
   if(race?.client_id===a.id){const project=await env.DB.prepare("SELECT public_project_code FROM projects WHERE id=?").bind(race.project_id).first();return out({ok:true,already_claimed:true,project_id:race.project_id,project_code:project?.public_project_code||code});}
   throw e;
  }
  await log(env,a.id,"legacy_video_order_claimed","project",projectId,{legacy_order_code:code,legacy_files_imported:(files.results||[]).length});
  return out({ok:true,project_id:projectId,project_code:code,files_imported:(files.results||[]).length,status},201);
 }
 if(m==="GET"&&p==="/v1/client/projects"){
  const a=await user(req,env,["client"]);
  const r=await env.DB.prepare("SELECT id,public_project_code,title,category,brief,requirements_json,json(requirements_json) AS requirements,video_count,raw_footage_minutes,final_duration_minutes,resolution,aspect_ratio,budget_type,budget_amount_minor,budget_currency,COALESCE((SELECT pay.status FROM payments pay WHERE pay.project_id=projects.id AND pay.payment_type IN ('client_advance','client_balance') ORDER BY pay.created_at DESC LIMIT 1),projects.legacy_payment_status,'quotation_pending') AS payment_status,priority,revisions_included,CASE WHEN client_visible_status='reviewing' THEN 'client_review' WHEN client_visible_status='in_progress' THEN 'in_progress' WHEN status IN ('submitted','under_review') THEN status WHEN status IN ('approved','matching','assigned','in_progress','revision') THEN CASE WHEN status IN ('approved','matching') THEN status ELSE 'in_progress' END WHEN status='quality_check' THEN 'quality_review' WHEN status IN ('client_review','completed') THEN status WHEN status IN ('cancelled','rejected') THEN 'closed' ELSE 'submitted' END AS status,CASE WHEN status IN ('approved','matching','assigned','in_progress','quality_check','client_review','revision','completed') THEN 1 ELSE 0 END AS application_locked,preferred_deadline,created_at,updated_at FROM projects WHERE client_id=? ORDER BY created_at DESC LIMIT 100").bind(a.id).all();
  const projects=(r.results||[]).map(p=>{let requirements={};try{requirements=JSON.parse(p.requirements_json||"{}");}catch{}return {...p,requirements};});
  return out({ok:true,projects});
 }
 // Resumable R2 multipart uploads: 50 MiB parts, up to 5 GiB per file.
 const multipartPart=p.match(/^\/v1\/uploads\/multipart\/([\w-]+)\/parts\/(\d+)$/);
 const multipartAction=p.match(/^\/v1\/uploads\/multipart\/([\w-]+)\/(complete|abort)$/);
 if(m==="POST"&&p==="/v1/uploads/multipart"){
  if(!env.MEDIA)return bad("Private media storage is not configured.",503);
  const a=await user(req,env,["client","editor"]),b=await req.json();
  if(!["project_file","submission"].includes(b.purpose))return bad("Upload purpose must be project_file or submission.");
  const purpose=b.purpose;
  const total=Number(b.size_bytes),partSize=50*1024*1024,maxSize=5*1024*1024*1024;
  const mime=txt(b.mime_type,100).toLowerCase(),allowed=["video/mp4","video/quicktime","video/x-matroska","audio/mpeg","audio/wav","audio/x-wav","image/jpeg","image/png","application/pdf","application/zip","application/octet-stream"];
  if(!Number.isSafeInteger(total)||total<=90*1024*1024||total>maxSize)return bad("Resumable upload supports files larger than 90 MB and up to 5 GB.",413,"invalid_upload_size");
  if(!allowed.includes(mime))return bad("This file type is not allowed.",415);
  const rawName=txt(b.filename,180)||"upload.bin",name=rawName.split(/[\\/]/).pop().replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,140)||"upload.bin";
  let projectId=null,assignmentId=null,key="";
  if(purpose==="project_file"){
   projectId=txt(b.project_id,100);
   const project=await env.DB.prepare("SELECT id,client_id FROM projects WHERE id=?").bind(projectId).first();
   if(!project)return bad("Project not found.",404);
   if(a.role==="client"&&project.client_id!==a.id)return bad("You cannot upload to this project.",403);
   if(a.role==="editor"){
    const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE project_id=? AND editor_id=? AND status IN ('active','revision')").bind(projectId,a.id).first();
    if(!assignment)return bad("Only the assigned editor can upload to this project.",403);
    assignmentId=assignment.id;
   }
   key="projects/"+projectId+"/source/"+uid("file")+"/"+name;
  }else{
   if(a.role!=="editor")return bad("Only assigned editors can submit deliverables.",403);
   assignmentId=txt(b.assignment_id,100);
   const assignment=await env.DB.prepare("SELECT id,project_id FROM assignments WHERE id=? AND editor_id=? AND status IN ('active','revision')").bind(assignmentId,a.id).first();
   if(!assignment)return bad("Assignment is not active for this editor.",403);
   projectId=assignment.project_id;
   key="assignments/"+assignmentId+"/multipart/"+uid("sub")+"/"+name;
  }
  const expectedParts=Math.ceil(total/partSize);
  const id=uid("upl"),disposition="attachment; filename*=UTF-8''"+encodeURIComponent(name);
  const upload=await env.MEDIA.createMultipartUpload(key,{httpMetadata:{contentType:mime,contentDisposition:disposition}});
  const expires=new Date(Date.now()+24*60*60*1000).toISOString();
  try{
   await env.DB.prepare("INSERT INTO multipart_upload_sessions(id,project_id,assignment_id,uploaded_by,purpose,r2_object_key,r2_upload_id,original_filename,mime_type,total_size_bytes,part_size_bytes,expected_parts,notes,status,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?)")
    .bind(id,projectId,assignmentId,a.id,purpose,key,upload.uploadId,name,mime,total,partSize,expectedParts,txt(b.notes,2000)||null,expires).run();
  }catch(e){await upload.abort();throw e;}
  await log(env,a.id,"multipart_upload_started","multipart_upload",id,{purpose,total_size_bytes:total,expected_parts:expectedParts});
  return out({ok:true,upload_id:id,part_size_bytes:partSize,expected_parts:expectedParts,expires_at:expires},201);
 }
 // Read-only inspection for a single multipart session. Never returns R2 object keys or provider upload IDs.
 const multipartInspect=p.match(/^\/v1\/admin\/multipart-uploads\/([\w-]+)\/inspect$/);
 if(m==="GET"&&multipartInspect){
  await user(req,env,["admin"]);
  const id=multipartInspect[1];
  const session=await env.DB.prepare("SELECT s.id,s.purpose,s.original_filename,s.total_size_bytes,s.part_size_bytes,s.expected_parts,s.status,s.created_at,s.expires_at,s.completed_at,s.project_id,s.assignment_id,u.email,u.role,COALESCE(cp.display_name,ep.display_name,u.email) AS uploader_name,p.public_project_code,p.title AS project_title FROM multipart_upload_sessions s JOIN users u ON u.id=s.uploaded_by LEFT JOIN client_profiles cp ON cp.user_id=u.id LEFT JOIN editor_profiles ep ON ep.user_id=u.id LEFT JOIN projects p ON p.id=s.project_id WHERE s.id=?").bind(id).first();
  if(!session)return bad("Upload session not found.",404);
  const rows=await env.DB.prepare("SELECT part_number,size_bytes,created_at,sha256 IS NOT NULL AS checksum_present FROM multipart_upload_parts WHERE session_id=? ORDER BY part_number").bind(id).all();
  const parts=(rows.results||[]).map(r=>({part_number:Number(r.part_number),size_bytes:Number(r.size_bytes),created_at:r.created_at,checksum_present:Boolean(r.checksum_present)}));
  const present=new Set(parts.map(r=>r.part_number)),expected=Number(session.expected_parts);
  const missing=[];for(let n=1;n<=expected;n++)if(!present.has(n))missing.push(n);
  return out({ok:true,session:{...session,total_size_bytes:Number(session.total_size_bytes),part_size_bytes:Number(session.part_size_bytes),expected_parts:expected,age_minutes:Math.max(0,Math.floor((Date.now()-new Date(session.created_at).getTime())/60000)),expired:session.status==="open"&&new Date(session.expires_at).getTime()<=Date.now()},parts,missing_parts:missing,integrity:{parts_with_checksum:parts.filter(x=>x.checksum_present).length,parts_without_checksum:parts.filter(x=>!x.checksum_present).length}});
 }
 // Append-only admin incident and resolution history for a multipart upload.
 const multipartIncidents=p.match(/^\/v1\/admin\/multipart-uploads\/([\w-]+)\/incidents$/);
 if(multipartIncidents&&(m==="GET"||m==="POST")){
  const actor=await user(req,env,["admin"]),sessionId=multipartIncidents[1];
  const session=await env.DB.prepare("SELECT id FROM multipart_upload_sessions WHERE id=?").bind(sessionId).first();
  if(!session)return bad("Upload session not found.",404);
  if(m==="GET"){
   const rows=await env.DB.prepare("SELECT i.id,i.incident_type,i.resolution_status,i.notes,i.created_at,u.email AS actor_email,COALESCE(cp.display_name,ep.display_name,u.email) AS actor_name FROM multipart_upload_incidents i JOIN users u ON u.id=i.actor_user_id LEFT JOIN client_profiles cp ON cp.user_id=u.id LEFT JOIN editor_profiles ep ON ep.user_id=u.id WHERE i.session_id=? ORDER BY i.created_at DESC LIMIT 50").bind(sessionId).all();
   return out({ok:true,incidents:rows.results||[]});
  }
  const body=await req.json(),incidentType=txt(body.incident_type,40),resolution=txt(body.resolution_status,40),notes=txt(body.notes,1000);
  if(!["upload_failed","unknown_completion","stale_completion","expired_session","integrity_issue","other"].includes(incidentType))return bad("Invalid incident type.");
  if(!["reviewed","awaiting_user","reupload_requested","resolved","escalated"].includes(resolution))return bad("Invalid resolution status.");
  if(!notes)return bad("A short resolution note is required.");
  const id=uid("inc");
  await env.DB.prepare("INSERT INTO multipart_upload_incidents(id,session_id,actor_user_id,incident_type,resolution_status,notes) VALUES(?,?,?,?,?,?)").bind(id,sessionId,actor.id,incidentType,resolution,notes).run();
  await log(env,actor.id,"multipart_upload_incident_recorded","multipart_upload",sessionId,{incident_id:id,incident_type:incidentType,resolution_status:resolution});
  return out({ok:true,incident_id:id,recorded:true},201);
 }
 // Admin-only operational view of multipart upload sessions; no R2 credentials or object keys returned.
 if(m==="GET"&&p==="/v1/admin/multipart-uploads"){
  await user(req,env,["admin"]);
  const stats=await env.DB.prepare("SELECT status,COUNT(*) AS sessions,COALESCE(SUM(total_size_bytes),0) AS bytes FROM multipart_upload_sessions GROUP BY status").all();
  const recent=await env.DB.prepare("SELECT s.id,s.purpose,s.original_filename,s.total_size_bytes,s.expected_parts,s.status,s.created_at,s.expires_at,COALESCE(x.parts_uploaded,0) AS parts_uploaded,COALESCE(x.bytes_uploaded,0) AS bytes_uploaded,u.email,u.role,COALESCE(cp.display_name,ep.display_name,u.email) AS uploader_name,p.public_project_code,p.title AS project_title FROM multipart_upload_sessions s JOIN users u ON u.id=s.uploaded_by LEFT JOIN client_profiles cp ON cp.user_id=u.id LEFT JOIN editor_profiles ep ON ep.user_id=u.id LEFT JOIN projects p ON p.id=s.project_id LEFT JOIN (SELECT session_id,COUNT(*) AS parts_uploaded,SUM(size_bytes) AS bytes_uploaded FROM multipart_upload_parts GROUP BY session_id) x ON x.session_id=s.id ORDER BY s.created_at DESC LIMIT 50").all();
  const totals={open:0,completed:0,aborted:0,unknown:0,completing:0,expired_open:0,total_bytes:0};
  for(const row of stats.results||[]){totals[row.status]=Number(row.sessions);totals.total_bytes+=Number(row.bytes||0);}
  const now=new Date().toISOString(),staleBefore=new Date(Date.now()-15*60*1000).toISOString();
  const expired=await env.DB.prepare("SELECT COUNT(*) AS n FROM multipart_upload_sessions WHERE status='open' AND expires_at<=?").bind(now).first();
  const attention=await env.DB.prepare("SELECT s.id,s.purpose,s.original_filename,s.total_size_bytes,s.expected_parts,s.status,s.created_at,s.expires_at,u.email,u.role,COALESCE(cp.display_name,ep.display_name,u.email) AS uploader_name,p.public_project_code FROM multipart_upload_sessions s JOIN users u ON u.id=s.uploaded_by LEFT JOIN client_profiles cp ON cp.user_id=u.id LEFT JOIN editor_profiles ep ON ep.user_id=u.id LEFT JOIN projects p ON p.id=s.project_id WHERE s.status='unknown' OR (s.status='completing' AND s.created_at<=?) OR (s.status='open' AND s.expires_at<=?) ORDER BY s.created_at ASC LIMIT 30").bind(staleBefore,now).all();
  const uploads=(recent.results||[]).map(r=>({...r,total_size_bytes:Number(r.total_size_bytes),expected_parts:Number(r.expected_parts),parts_uploaded:Number(r.parts_uploaded),bytes_uploaded:Number(r.bytes_uploaded),expired_open:r.status==="open"&&new Date(r.expires_at).getTime()<=Date.now()}));
  const needsReview=(attention.results||[]).map(r=>({...r,total_size_bytes:Number(r.total_size_bytes),expected_parts:Number(r.expected_parts),age_minutes:Math.max(0,Math.floor((Date.now()-new Date(r.created_at).getTime())/60000)),reason:r.status==="unknown"?"Storage completion outcome is uncertain; reconcile before retrying.":r.status==="completing"?"Completion has remained in progress for over 15 minutes; inspect storage and metadata.":"Session expired and is awaiting scheduled cleanup."}));
  totals.expired_open=Number(expired?.n||0);
  return out({ok:true,totals,uploads,attention:needsReview});
 }
 // Admin-only history for hourly multipart cleanup executions.
 if(m==="GET"&&p==="/v1/admin/multipart-cleanup-runs"){
  await user(req,env,["admin"]);
  const rows=await env.DB.prepare("SELECT id,started_at,finished_at,status,checked,aborted,failed,error_message FROM multipart_cleanup_runs ORDER BY started_at DESC LIMIT 30").all();
  return out({ok:true,runs:(rows.results||[]).map(r=>({...r,checked:Number(r.checked||0),aborted:Number(r.aborted||0),failed:Number(r.failed||0)}))});
 }
 // Recent multipart upload history is limited to the authenticated account.
 if(m==="GET"&&p==="/v1/uploads/multipart/history"){
  const a=await user(req,env,["client","editor"]);
  const rows=await env.DB.prepare("SELECT s.id,s.project_id,s.assignment_id,s.purpose,s.original_filename,s.total_size_bytes,s.expected_parts,s.status,s.created_at,s.expires_at,s.completed_at,COALESCE(x.parts_uploaded,0) AS parts_uploaded,COALESCE(x.bytes_uploaded,0) AS bytes_uploaded FROM multipart_upload_sessions s LEFT JOIN (SELECT session_id,COUNT(*) AS parts_uploaded,SUM(size_bytes) AS bytes_uploaded FROM multipart_upload_parts GROUP BY session_id) x ON x.session_id=s.id WHERE s.uploaded_by=? ORDER BY s.created_at DESC LIMIT 30").bind(a.id).all();
  return out({ok:true,uploads:(rows.results||[]).map(r=>({...r,total_size_bytes:Number(r.total_size_bytes),expected_parts:Number(r.expected_parts),parts_uploaded:Number(r.parts_uploaded),bytes_uploaded:Number(r.bytes_uploaded)}))});
 }
 const multipartSession=p.match(/^\/v1\/uploads\/multipart\/([\w-]+)$/);
 if(m==="GET"&&multipartSession){
  const a=await user(req,env,["client","editor"]),id=multipartSession[1];
  const session=await env.DB.prepare("SELECT id,purpose,original_filename,total_size_bytes,part_size_bytes,expected_parts,status,expires_at,uploaded_by FROM multipart_upload_sessions WHERE id=?").bind(id).first();
  if(!session)return bad("Upload session not found.",404);
  if(session.uploaded_by!==a.id)return bad("This upload session belongs to another account.",403);
  if(session.status!=="open"||new Date(session.expires_at).getTime()<Date.now())return bad("Upload session is not active or has expired.",410);
  const rows=await env.DB.prepare("SELECT part_number,size_bytes,sha256 FROM multipart_upload_parts WHERE session_id=? ORDER BY part_number").bind(id).all();
  return out({ok:true,upload_id:id,status:session.status,filename:session.original_filename,total_size_bytes:session.total_size_bytes,expected_parts:session.expected_parts,part_size_bytes:session.part_size_bytes,uploaded_parts:(rows.results||[]).map(x=>({part_number:Number(x.part_number),size_bytes:Number(x.size_bytes),sha256:x.sha256||null})),expires_at:session.expires_at});
 }
 if(m==="PUT"&&multipartPart){
  if(!env.MEDIA)return bad("Private media storage is not configured.",503);
  const a=await user(req,env,["client","editor"]),id=multipartPart[1],partNumber=Number(multipartPart[2]);
  const session=await env.DB.prepare("SELECT * FROM multipart_upload_sessions WHERE id=?").bind(id).first();
  if(!session)return bad("Upload session not found.",404);
  if(session.uploaded_by!==a.id)return bad("This upload session belongs to another account.",403);
  if(session.status!=="open"||new Date(session.expires_at).getTime()<Date.now())return bad("Upload session is not active or has expired.",410);
  if(session.purpose==="project_file"){
   if(a.role==="client"){
    const project=await env.DB.prepare("SELECT id FROM projects WHERE id=? AND client_id=?").bind(session.project_id,a.id).first();
    if(!project)return bad("You no longer have access to this project.",403);
   }else{
    const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE id=? AND project_id=? AND editor_id=? AND status IN ('active','submitted','quality_check','revision','approved','completed')").bind(session.assignment_id,session.project_id,a.id).first();
    if(!assignment)return bad("The original project assignment is no longer eligible to upload this file.",403);
   }
  }else{
   const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE id=? AND editor_id=? AND status IN ('active','revision')").bind(session.assignment_id,a.id).first();
   if(!assignment)return bad("Assignment is no longer active for submission.",403);
  }
  if(!Number.isInteger(partNumber)||partNumber<1||partNumber>session.expected_parts)return bad("Invalid part number.");
  const expected=Math.min(session.part_size_bytes,session.total_size_bytes-(partNumber-1)*session.part_size_bytes);
  const declared=Number(req.headers.get("content-length")||0);if(declared&&declared!==expected)return bad("Part Content-Length does not match the expected chunk size.",400,"part_size_mismatch");
  const now=new Date().toISOString();
  await clearExpiredMultipartPartLocks(env,id,now);
  const leaseToken=uid("partlock"),leaseExpires=new Date(Date.now()+2*60*60*1000).toISOString();
  const reservation=await env.DB.batch([
   env.DB.prepare("INSERT INTO multipart_upload_part_locks(session_id,part_number,lease_token,lease_expires_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM multipart_upload_sessions WHERE id=? AND uploaded_by=? AND status='open' AND expires_at>?) ON CONFLICT(session_id,part_number) DO UPDATE SET lease_token=excluded.lease_token,lease_expires_at=excluded.lease_expires_at WHERE multipart_upload_part_locks.lease_expires_at<=?").bind(id,partNumber,leaseToken,leaseExpires,id,a.id,now,now),
   env.DB.prepare("UPDATE multipart_upload_sessions SET active_parts=active_parts+1 WHERE id=? AND uploaded_by=? AND status='open' AND expires_at>? AND EXISTS(SELECT 1 FROM multipart_upload_part_locks WHERE session_id=? AND part_number=? AND lease_token=?)").bind(id,a.id,now,id,partNumber,leaseToken)
  ]);
  if(Number(reservation[0]?.meta?.changes||0)!==1)return bad("This file part is already being uploaded. Wait for it to finish before retrying.",409,"multipart_part_in_progress");
  if(Number(reservation[1]?.meta?.changes||0)!==1){
   await env.DB.prepare("DELETE FROM multipart_upload_part_locks WHERE session_id=? AND part_number=? AND lease_token=?").bind(id,partNumber,leaseToken).run();
   return bad("Upload session is no longer accepting parts.",409,"multipart_not_accepting_parts");
  }
  try{
   const data=await req.arrayBuffer(),actual=data.byteLength;
   if(actual!==expected)return bad("Uploaded part byte count does not match the expected size.",actual>expected?413:400,"part_size_mismatch");
   const digest=await crypto.subtle.digest("SHA-256",data),partSha256=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
   const uploaded=await env.MEDIA.resumeMultipartUpload(session.r2_object_key,session.r2_upload_id).uploadPart(partNumber,data);
   await env.DB.prepare("INSERT INTO multipart_upload_parts(session_id,part_number,etag,size_bytes,sha256) VALUES(?,?,?,?,?) ON CONFLICT(session_id,part_number) DO UPDATE SET etag=excluded.etag,size_bytes=excluded.size_bytes,sha256=excluded.sha256,uploaded_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,partNumber,uploaded.etag,actual,partSha256).run();
   return out({ok:true,upload_id:id,part_number:partNumber,size_bytes:actual,etag:uploaded.etag});
  }finally{
   await env.DB.batch([
    env.DB.prepare("UPDATE multipart_upload_sessions SET active_parts=CASE WHEN active_parts>0 THEN active_parts-1 ELSE 0 END WHERE id=? AND EXISTS(SELECT 1 FROM multipart_upload_part_locks WHERE session_id=? AND part_number=? AND lease_token=?)").bind(id,id,partNumber,leaseToken),
    env.DB.prepare("DELETE FROM multipart_upload_part_locks WHERE session_id=? AND part_number=? AND lease_token=?").bind(id,partNumber,leaseToken)
   ]);
  }
 }
 if(m==="POST"&&multipartAction){
  if(!env.MEDIA)return bad("Private media storage is not configured.",503);
  const a=await user(req,env,["client","editor"]),id=multipartAction[1],action=multipartAction[2];
  const session=await env.DB.prepare("SELECT * FROM multipart_upload_sessions WHERE id=?").bind(id).first();
  if(!session)return bad("Upload session not found.",404);
  if(session.uploaded_by!==a.id)return bad("This upload session belongs to another account.",403);
  if(action==="abort"){
   if(session.status!=="open")return bad("Only an open upload can be aborted.",409);
   const expiredLocks=await clearExpiredMultipartPartLocks(env,id);
   session.active_parts=Math.max(0,Number(session.active_parts||0)-expiredLocks);
   const activeLock=await env.DB.prepare("SELECT 1 AS active FROM multipart_upload_part_locks WHERE session_id=? LIMIT 1").bind(id).first();
   if(Number(session.active_parts||0)>0||activeLock)return bad("File parts are still uploading. Wait before aborting this upload.",409,"multipart_parts_in_progress");
   const claimed=await env.DB.prepare("UPDATE multipart_upload_sessions SET status='aborted' WHERE id=? AND status='open' AND active_parts=0 AND NOT EXISTS(SELECT 1 FROM multipart_upload_part_locks WHERE session_id=?)").bind(id,id).run();
   if(Number(claimed.meta?.changes||0)!==1)return bad("Upload is busy or no longer open.",409,"multipart_abort_conflict");
   try{await env.MEDIA.resumeMultipartUpload(session.r2_object_key,session.r2_upload_id).abort();}
   catch(e){await env.DB.prepare("UPDATE multipart_upload_sessions SET status='unknown' WHERE id=? AND status='aborted'").bind(id).run();return bad("Storage abort could not be confirmed. Contact CSA before retrying.",502,"multipart_abort_unknown");}
   await log(env,a.id,"multipart_upload_aborted","multipart_upload",id,{});
   return out({ok:true,status:"aborted"});
  }
  if(session.status!=="open"||new Date(session.expires_at).getTime()<Date.now())return bad("Upload session is not active or has expired.",410);
  if(session.purpose==="project_file"){
   const project=await env.DB.prepare("SELECT id,client_id FROM projects WHERE id=?").bind(session.project_id).first();
   if(!project)return bad("Project no longer exists.",404);
   if(a.role==="client"&&project.client_id!==a.id)return bad("You no longer have access to this project.",403);
   if(a.role==="editor"){
    const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE id=? AND project_id=? AND editor_id=? AND status IN ('active','submitted','quality_check','revision','approved','completed')").bind(session.assignment_id,session.project_id,a.id).first();
    if(!assignment)return bad("The original project assignment is no longer eligible to finish this upload.",403);
   }
  }else{
   const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE id=? AND editor_id=? AND status IN ('active','revision')").bind(session.assignment_id,a.id).first();
   if(!assignment)return bad("Assignment is no longer active for submission.",403);
  }
  const rows=await env.DB.prepare("SELECT part_number,etag,size_bytes FROM multipart_upload_parts WHERE session_id=? ORDER BY part_number").bind(id).all();
  const parts=rows.results||[];
  if(parts.length!==session.expected_parts||parts.some((x,i)=>Number(x.part_number)!==i+1))return bad("Some upload parts are missing. Upload all parts before completing.",409,"parts_incomplete");
  if(parts.reduce((n,x)=>n+Number(x.size_bytes),0)!==session.total_size_bytes)return bad("Uploaded part sizes do not match the original file size.",400,"total_size_mismatch");
  const expiredLocks=await clearExpiredMultipartPartLocks(env,id);
  session.active_parts=Math.max(0,Number(session.active_parts||0)-expiredLocks);
  const activeLock=await env.DB.prepare("SELECT 1 AS active FROM multipart_upload_part_locks WHERE session_id=? LIMIT 1").bind(id).first();
  if(Number(session.active_parts||0)>0||activeLock)return bad("Some file parts are still uploading. Wait for them to finish before completing.",409,"multipart_parts_in_progress");
  const claimed=await env.DB.prepare("UPDATE multipart_upload_sessions SET status='completing' WHERE id=? AND status='open' AND active_parts=0 AND NOT EXISTS(SELECT 1 FROM multipart_upload_part_locks WHERE session_id=?)").bind(id,id).run();
  if(!claimed.meta?.changes)return bad("Upload completion is already in progress or file parts are still uploading.",409,"multipart_completion_conflict");
  let object;
  try{object=await env.MEDIA.resumeMultipartUpload(session.r2_object_key,session.r2_upload_id).complete(parts.map(x=>({partNumber:Number(x.part_number),etag:x.etag})));}
  catch(e){await env.DB.prepare("UPDATE multipart_upload_sessions SET status='unknown' WHERE id=?").bind(id).run();return bad("Storage completion outcome is uncertain. Contact CSA before retrying this upload.",502,"multipart_completion_unknown");}
  let storedObject;
  try{storedObject=await env.MEDIA.head(session.r2_object_key);}catch(e){
   await env.DB.prepare("UPDATE multipart_upload_sessions SET status='unknown' WHERE id=?").bind(id).run();
   return bad("Upload completed but storage verification failed. Contact CSA before retrying.",502,"multipart_storage_verification_unknown");
  }
  if(!storedObject||Number(storedObject.size)!==Number(session.total_size_bytes)){
   await env.DB.prepare("UPDATE multipart_upload_sessions SET status='unknown' WHERE id=?").bind(id).run();
   return bad("Stored file size could not be verified. Contact CSA before retrying.",502,"multipart_storage_size_mismatch");
  }
  try{
   if(session.purpose==="project_file"){
    const fileId=uid("file");
    const saved=await env.DB.prepare("INSERT INTO project_files(id,project_id,uploaded_by,r2_object_key,original_filename,mime_type,size_bytes,access_scope) SELECT ?,p.id,?,?,?,?,?,'assigned_editor' FROM projects p WHERE p.id=? AND ((?='client' AND p.client_id=?) OR (?='editor' AND EXISTS(SELECT 1 FROM assignments x WHERE x.id=? AND x.project_id=p.id AND x.editor_id=? AND x.status IN ('active','submitted','quality_check','revision','approved','completed'))))").bind(fileId,a.id,session.r2_object_key,session.original_filename,session.mime_type,session.total_size_bytes,session.project_id,a.role,a.id,a.role,session.assignment_id,a.id).run();
    if(Number(saved.meta?.changes||0)!==1)throw new Error("multipart_project_access_changed");
   }else{
    const submissionId=uid("sub");
    const results=await env.DB.batch([
     env.DB.prepare("INSERT INTO work_submissions(id,assignment_id,submitted_by,r2_object_key,version_number,notes,qc_status,original_filename,mime_type,size_bytes) SELECT ?,x.id,?,?,COALESCE((SELECT MAX(s.version_number)+1 FROM work_submissions s WHERE s.assignment_id=x.id),1),?,'pending',?,?,? FROM assignments x WHERE x.id=? AND x.editor_id=? AND x.status IN ('active','revision') AND EXISTS(SELECT 1 FROM projects p WHERE p.id=x.project_id AND p.status IN ('assigned','in_progress','revision'))").bind(submissionId,a.id,session.r2_object_key,session.notes,session.original_filename,session.mime_type,session.total_size_bytes,session.assignment_id,a.id),
     env.DB.prepare("UPDATE assignments SET status='submitted' WHERE id=? AND editor_id=? AND status IN ('active','revision') AND EXISTS(SELECT 1 FROM work_submissions WHERE id=? AND assignment_id=?)").bind(session.assignment_id,a.id,submissionId,session.assignment_id),
     env.DB.prepare("UPDATE projects SET status='quality_check',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('assigned','in_progress','revision') AND EXISTS(SELECT 1 FROM work_submissions s JOIN assignments x ON x.id=s.assignment_id WHERE s.id=? AND s.assignment_id=? AND x.project_id=projects.id AND x.status='submitted')").bind(session.project_id,submissionId,session.assignment_id)
    ]);
    if(Number(results?.[0]?.meta?.changes||0)!==1||Number(results?.[1]?.meta?.changes||0)!==1||Number(results?.[2]?.meta?.changes||0)!==1)throw new Error("multipart_assignment_state_changed");
   }
   const marked=await env.DB.prepare("UPDATE multipart_upload_sessions SET status='completed',completed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='completing'").bind(id).run();
   if(Number(marked.meta?.changes||0)!==1)throw new Error("multipart_session_state_changed");
  }catch(e){await env.DB.prepare("UPDATE multipart_upload_sessions SET status='unknown' WHERE id=?").bind(id).run();return bad("File is stored but CSA metadata finalization needs manual reconciliation.",500,"multipart_finalize_unknown");}
  await log(env,a.id,"multipart_upload_completed","multipart_upload",id,{purpose:session.purpose,size_bytes:session.total_size_bytes,etag:object?.etag||null});
  return out({ok:true,status:"completed",purpose:session.purpose,size_bytes:session.total_size_bytes});
 }
 if(m==="PUT"&&p.startsWith("/v1/projects/")&&p.endsWith("/files")){
  if(!env.MEDIA)return bad("Private media storage is not configured.",503);
  const projectId=p.split("/")[3],a=await user(req,env,["client","editor","admin"]);
  const project=await env.DB.prepare("SELECT id,client_id FROM projects WHERE id=?").bind(projectId).first();
  if(!project)return bad("Project not found.",404);
  if(a.role==="client"&&project.client_id!==a.id)return bad("You cannot upload to this project.",403);
  let assignmentId=null;
  if(a.role==="editor"){
   const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE project_id=? AND editor_id=? AND status IN ('active','revision')").bind(projectId,a.id).first();
   if(!assignment)return bad("Only the assigned editor can upload to this project.",403);
   assignmentId=assignment.id;
  }
  const size=Number(req.headers.get("content-length")||0),mime=txt(req.headers.get("content-type"),100).split(";")[0].toLowerCase();
  if(!size||size>90*1024*1024)return bad("File must include Content-Length and be 90 MB or smaller for this staging uploader.",413);
  const allowed=["video/mp4","video/quicktime","video/x-matroska","audio/mpeg","audio/wav","audio/x-wav","image/jpeg","image/png","application/pdf","application/zip","application/octet-stream"];
  if(!allowed.includes(mime))return bad("This file type is not allowed.",415);
  const rawName=txt(req.headers.get("x-file-name"),180)||"upload.bin",name=rawName.split(/[\/]/).pop().replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,140)||"upload.bin";
  const fileId=uid("file"),key="projects/"+projectId+"/source/"+fileId+"/"+name;
  let actualSize=0;
  const limitedBody=req.body.pipeThrough(new TransformStream({
   transform(chunk,controller){
    actualSize+=chunk.byteLength;
    if(actualSize>90*1024*1024){controller.error(new Error("upload_too_large"));return;}
    controller.enqueue(chunk);
   }
  }));
  try{
   await env.MEDIA.put(key,limitedBody,{httpMetadata:{contentType:mime,contentDisposition:"attachment; filename*=UTF-8''"+encodeURIComponent(name)}});
  }catch(e){
   if(String(e?.message||"").includes("upload_too_large"))return bad("Actual uploaded file size exceeds the 90 MB staging limit.",413,"file_too_large");
   throw e;
  }
  if(actualSize!==size){
   await env.MEDIA.delete(key);
   return bad("Uploaded byte count does not match Content-Length. Please retry the upload.",400,"content_length_mismatch");
  }
  let saved;
  try{
   saved=await env.DB.prepare("INSERT INTO project_files(id,project_id,uploaded_by,r2_object_key,original_filename,mime_type,size_bytes,access_scope) SELECT ?,p.id,?,?,?,?,?,'assigned_editor' FROM projects p WHERE p.id=? AND ((?='client' AND p.client_id=?) OR (?='editor' AND EXISTS(SELECT 1 FROM assignments x WHERE x.id=? AND x.project_id=p.id AND x.editor_id=? AND x.status IN ('active','revision'))) OR ?='admin')").bind(fileId,a.id,key,name,mime,actualSize,projectId,a.role,a.id,a.role,assignmentId,a.id,a.role).run();
  }catch(error){
   try{await env.MEDIA.delete(key);}catch(cleanupError){console.warn(JSON.stringify({event:"project_upload_orphan_cleanup_failed",project_id:projectId,file_id:fileId,error:String(cleanupError?.message||cleanupError)}));}
   throw error;
  }
  if(Number(saved.meta?.changes||0)!==1){
   try{await env.MEDIA.delete(key);}catch(cleanupError){console.warn(JSON.stringify({event:"project_upload_orphan_cleanup_failed",project_id:projectId,file_id:fileId,error:String(cleanupError?.message||cleanupError)}));}
   return bad("Project access changed while the file was uploading. The file was discarded; please refresh and retry.",403,"project_upload_access_changed");
  }
  await log(env,a.id,"project_file_uploaded","project_file",fileId,{project_id:projectId,size_bytes:size,mime_type:mime});
  return out({ok:true,file_id:fileId,filename:name,size_bytes:size,status:"stored_privately"},201);
 }
 const projectFiles=p.match(/^\/v1\/projects\/([\w-]+)\/files$/);
 if(m==="GET"&&projectFiles){
  const a=await user(req,env,["client","editor","admin"]),project=await env.DB.prepare("SELECT id,client_id FROM projects WHERE id=?").bind(projectFiles[1]).first();
  if(!project)return bad("Project not found.",404);
  let allowed=a.role==="admin"||a.id===project.client_id;
  if(a.role==="editor"){const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE project_id=? AND editor_id=? AND status IN ('active','submitted','quality_check','revision','approved','completed')").bind(project.id,a.id).first();allowed=!!assignment;}
  if(!allowed)return bad("You cannot view files for this project.",403);
  const r=await env.DB.prepare("SELECT id,original_filename,mime_type,size_bytes,created_at FROM project_files WHERE project_id=? ORDER BY created_at ASC").bind(project.id).all();
  return out({ok:true,files:r.results||[]});
 }
 const deliver=p.match(/^\/v1\/client\/projects\/([\w-]+)\/deliverables$/);
 if(m==="GET"&&deliver){
  const a=await user(req,env,["client"]),project=await env.DB.prepare("SELECT id,status,revisions_included FROM projects WHERE id=? AND client_id=?").bind(deliver[1],a.id).first();
  if(!project)return bad("Project not found.",404);
  if(env.LEGACY_VIDEO_DB&&env.LEGACY_VIDEO_BUCKET){
   const claim=await env.DB.prepare("SELECT legacy_order_id,legacy_order_code FROM legacy_video_order_claims WHERE project_id=? AND client_id=?").bind(project.id,a.id).first();
   if(claim){
    const finals=await env.LEGACY_VIDEO_DB.prepare("SELECT f.object_key,f.original_filename,f.content_type,f.file_size_bytes,f.created_at FROM video_editing_files f JOIN video_editing_orders o ON o.id=f.order_id WHERE f.order_id=? AND f.file_role='final' AND f.upload_state='complete' AND f.review_status='approved' AND o.is_draft=0 AND o.order_status='Final delivery'").bind(claim.legacy_order_id).all();
    for(const f of finals.results||[]){
     const object=await env.LEGACY_VIDEO_BUCKET.head(f.object_key);
     if(!object||Number(object.size)!==Number(f.file_size_bytes)||object.customMetadata?.orderCode!==claim.legacy_order_code||object.customMetadata?.role!=="final")continue;
     await env.DB.prepare("INSERT INTO project_files(id,project_id,uploaded_by,r2_object_key,original_filename,mime_type,size_bytes,access_scope,created_at) SELECT ?,?,?,?,?,?,?,'client_and_admin',? WHERE EXISTS(SELECT 1 FROM legacy_video_order_claims WHERE project_id=? AND legacy_order_id=? AND client_id=?) AND NOT EXISTS(SELECT 1 FROM project_files WHERE r2_object_key=?)").bind(uid("file"),project.id,a.id,"legacyvideo/"+f.object_key,f.original_filename,f.content_type||"application/octet-stream",Number(f.file_size_bytes||0),f.created_at||new Date().toISOString(),project.id,claim.legacy_order_id,a.id,"legacyvideo/"+f.object_key).run();
    }
   }
  }
  const r=await env.DB.prepare("SELECT s.id,s.version_number,s.original_filename,s.mime_type,s.size_bytes,s.submitted_at FROM work_submissions s JOIN assignments x ON x.id=s.assignment_id WHERE x.project_id=? AND s.qc_status='approved' ORDER BY s.submitted_at DESC").bind(project.id).all();
  const legacyFiles=await env.DB.prepare("SELECT id,original_filename,mime_type,size_bytes,created_at AS submitted_at FROM project_files WHERE project_id=? AND access_scope='client_and_admin' AND r2_object_key LIKE 'legacyvideo/%' ORDER BY created_at DESC").bind(project.id).all();
  const history=await env.DB.prepare("SELECT id,request_number,submission_id,notes,status,created_at,resolved_at FROM client_revision_requests WHERE project_id=? AND client_id=? ORDER BY request_number DESC LIMIT 50").bind(project.id,a.id).all();
  const used=(history.results||[]).length,included=Number(project.revisions_included||0),remaining=Math.max(0,included-used),open=(history.results||[]).some(x=>x.status==="open"||x.status==="in_progress");
  return out({ok:true,deliverables:r.results||[],legacy_final_files:legacyFiles.results||[],revision_requests:history.results||[],revision_policy:{included,used,remaining,can_request:project.status==="client_review"&&remaining>0&&!open&&(r.results||[]).length>0}});
 }
 const clientReview=p.match(/^\/v1\/client\/projects\/([\w-]+)\/(review|approve|revisions)$/);
 if(m==="POST"&&clientReview){
  const a=await user(req,env,["client"]),b=await req.json(),action=clientReview[2],decision=action==="approve"?"approve":action==="revisions"?"request_revision":txt(b.decision,30),note=txt(b.notes||b.note,2000),requestedSubmissionId=txt(b.submission_id,100);
  if(!["approve","request_revision"].includes(decision))return bad("Decision must be approve or request_revision.");
  const project=await env.DB.prepare("SELECT id,status,client_id,public_project_code,revisions_included FROM projects WHERE id=? AND client_id=?").bind(clientReview[1],a.id).first();
  if(!project)return bad("Project not found.",404);
  const latest=await env.DB.prepare("SELECT s.id AS submission_id,s.assignment_id,s.version_number,a.offer_id,a.editor_id,a.status AS assignment_status,o.status AS offer_status,o.proposed_fee_minor,o.fee_currency FROM work_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN project_offers o ON o.id=a.offer_id WHERE a.project_id=? AND a.status IN ('approved','completed') AND o.status='assigned' AND s.qc_status='approved' ORDER BY s.submitted_at DESC LIMIT 1").bind(project.id).first();
  if(!latest)return bad("There is no QC-approved deliverable ready for client review.",409,"approved_deliverable_required");
   if(action==="revisions"&&requestedSubmissionId&&requestedSubmissionId!==latest.submission_id)return bad("The selected delivery is no longer the latest QC-approved version. Refresh your project.",409,"stale_delivery_selection");
  if(decision==="request_revision"){
   if(latest.assignment_status!=="approved")return bad("Only the active approved assignment can receive a client revision request.",409);
   if(note.length<5)return bad("Please describe the requested revision in at least 5 characters.");
   if(project.status!=="client_review")return bad("The project is not currently awaiting client review.",409);
   const existing=await env.DB.prepare("SELECT id,submission_id,request_number,status FROM client_revision_requests WHERE project_id=? AND status IN ('open','in_progress') ORDER BY request_number DESC LIMIT 1").bind(project.id).first();
    if(existing){if(existing.submission_id===latest.submission_id)return out({ok:true,status:"revision_requested",revision_request_id:existing.id,request_number:existing.request_number,idempotent:true});return bad("A revision request is already open for this project.",409,"revision_request_already_open");}
    const usedRow=await env.DB.prepare("SELECT COUNT(*) AS used FROM client_revision_requests WHERE project_id=?").bind(project.id).first(),used=Number(usedRow?.used||0),included=Number(project.revisions_included||0);
    if(used>=included)return bad("Your included revision limit has been reached. Contact CSA for additional changes.",409,"revision_limit_reached");
   
   const seq=await env.DB.prepare("SELECT COALESCE(MAX(request_number),0)+1 AS n FROM client_revision_requests WHERE project_id=?").bind(project.id).first(),requestId=uid("crv"),requestNumber=Number(seq?.n||1);
   try{
    const results=await env.DB.batch([
     env.DB.prepare("INSERT INTO client_revision_requests(id,project_id,assignment_id,submission_id,client_id,request_number,notes,status) SELECT ?,?,?,?,?,?,?,'open' WHERE EXISTS(SELECT 1 FROM projects WHERE id=? AND client_id=? AND status='client_review') AND EXISTS(SELECT 1 FROM work_submissions s JOIN assignments x ON x.id=s.assignment_id WHERE s.id=? AND s.qc_status='approved' AND x.id=? AND x.status='approved')").bind(requestId,project.id,latest.assignment_id,latest.submission_id,a.id,requestNumber,note,project.id,a.id,latest.submission_id,latest.assignment_id),
     env.DB.prepare("UPDATE work_submissions SET qc_status='changes_requested' WHERE id=? AND qc_status='approved' AND EXISTS(SELECT 1 FROM client_revision_requests WHERE id=?)").bind(latest.submission_id,requestId),
     env.DB.prepare("UPDATE assignments SET status='revision' WHERE id=? AND status='approved' AND EXISTS(SELECT 1 FROM work_submissions s WHERE s.id=? AND s.assignment_id=assignments.id AND s.qc_status='changes_requested') AND EXISTS(SELECT 1 FROM client_revision_requests WHERE id=?)").bind(latest.assignment_id,latest.submission_id,requestId),
     env.DB.prepare("UPDATE projects SET status='revision',client_visible_status='revision',client_approved_at=NULL,client_approved_by=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='client_review' AND EXISTS(SELECT 1 FROM client_revision_requests WHERE id=?) AND EXISTS(SELECT 1 FROM work_submissions s JOIN assignments x ON x.id=s.assignment_id WHERE s.id=? AND s.qc_status='changes_requested' AND x.status='revision')").bind(project.id,requestId,latest.submission_id)
    ]);
    if(results.some((r)=>Number(r?.meta?.changes||0)!==1))return bad("The delivery or project state changed before the revision request could be applied. Refresh and retry.",409,"client_revision_conflict");
   }catch(error){return bad("Revision request could not be recorded; refresh the project and retry.",409,"client_revision_conflict");}
   await log(env,a.id,"client_revision_requested","project",project.id,{assignment_id:latest.assignment_id,submission_id:latest.submission_id,request_number:requestNumber,notes:note});
   return out({ok:true,status:"revision_requested",revision_request_id:requestId,request_number:requestNumber,remaining_revisions:Math.max(0,included-used-1)});
  }
  if(project.status==="completed"){
   const payout=await env.DB.prepare("SELECT id,amount_minor,currency,status FROM editor_payouts WHERE offer_id=?").bind(latest.offer_id).first();
   if(payout)return out({ok:true,status:"completed",already_approved:true,project_code:project.public_project_code,payout_id:payout.id,payout_amount_minor:payout.amount_minor,currency:payout.currency,payout_status:payout.status});
   return bad("Project is completed but its payout record needs Finance reconciliation.",409,"completed_project_payout_missing");
  }
  if(project.status!=="client_review"||latest.assignment_status!=="approved"||latest.offer_status!=="assigned")return bad("The project, assignment or offer is not ready for client approval.",409,"client_review_state_conflict");
  const quote=await env.DB.prepare("SELECT id,total_amount_minor,base_cost_minor,margin_minor,currency,payment_status FROM client_quotes WHERE project_id=? AND client_id=? AND status='accepted' ORDER BY created_at DESC LIMIT 1").bind(project.id,a.id).first();
  if(!quote)return bad("An accepted client quotation is required before completion.",409,"accepted_quote_required");
  const paidRow=await env.DB.prepare("SELECT COALESCE(SUM(amount_minor),0) AS paid FROM payments WHERE quote_id=? AND payment_type IN ('client_advance','client_balance') AND status='succeeded'").bind(quote.id).first(),paid=Number(paidRow?.paid||0),balance=Math.max(0,Number(quote.total_amount_minor)-paid);
  const openRefunds=await env.DB.prepare("SELECT COUNT(*) AS n FROM client_refund_requests cr JOIN payments pay ON pay.id=cr.payment_id WHERE pay.quote_id=? AND cr.status IN ('requested','under_review','approved','processing','unknown')").bind(quote.id).first();
  if(Number(openRefunds?.n||0)>0)return bad("Resolve open client refund requests before approving the project.",409,"client_refund_hold");
  if(balance>0){
   await env.DB.prepare("UPDATE client_quotes SET payment_status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(paid>0?"partial":"unpaid",quote.id).run();
   return out({ok:false,error:"Final client balance payment is still due.",code:"client_balance_due",paid_minor:paid,balance_due_minor:balance,total_minor:quote.total_amount_minor,quote_id:quote.id},409);
  }
  if(quote.currency!==latest.fee_currency||Number(quote.base_cost_minor)!==Number(latest.proposed_fee_minor))return bad("Editor fee does not match the accepted client quotation base cost. Finance must reconcile this before approval.",409,"payout_amount_mismatch");
  await env.DB.prepare("UPDATE client_quotes SET payment_status='paid',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(quote.id).run();
  const existingPayout=await env.DB.prepare("SELECT id,project_id,editor_id,status,amount_minor,currency FROM editor_payouts WHERE offer_id=?").bind(latest.offer_id).first();
  if(existingPayout&&(existingPayout.project_id!==project.id||existingPayout.editor_id!==latest.editor_id||Number(existingPayout.amount_minor)!==Number(latest.proposed_fee_minor)||existingPayout.currency!==latest.fee_currency))return bad("An existing payout does not match the approved project and editor fee. Finance reconciliation is required.",409,"payout_record_mismatch");
  if(existingPayout?.status==="cancelled")return bad("The payout for this offer was cancelled; Finance must review before completing the project.",409,"payout_cancelled");
  const payoutId=existingPayout?.id||uid("pyo");
  const approvalResults=await env.DB.batch([
   env.DB.prepare("UPDATE projects SET status='completed',client_visible_status='completed',client_approved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),client_approved_by=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='client_review' AND EXISTS(SELECT 1 FROM assignments x JOIN project_offers o ON o.id=x.offer_id WHERE x.id=? AND x.status='approved' AND o.status='assigned')").bind(a.id,project.id,latest.assignment_id),
   env.DB.prepare("UPDATE assignments SET status='completed' WHERE id=? AND status='approved' AND EXISTS(SELECT 1 FROM projects WHERE id=? AND status='completed')").bind(latest.assignment_id,project.id),
   env.DB.prepare("INSERT OR IGNORE INTO editor_payouts(id,offer_id,project_id,editor_id,amount_minor,currency,status,created_by,note) SELECT ?,?,?,?,?,?,'pending_approval',?,? WHERE EXISTS(SELECT 1 FROM projects WHERE id=? AND status='completed') AND EXISTS(SELECT 1 FROM assignments WHERE id=? AND status='completed')").bind(payoutId,latest.offer_id,project.id,latest.editor_id,latest.proposed_fee_minor,latest.fee_currency,a.id,"Created after client approval and full quote payment.",project.id,latest.assignment_id),
   env.DB.prepare("UPDATE client_revision_requests SET status='completed',resolved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE project_id=? AND status IN ('open','in_progress') AND EXISTS(SELECT 1 FROM projects WHERE id=? AND status='completed')").bind(project.id,project.id)
  ]);
  if(Number(approvalResults?.[0]?.meta?.changes||0)!==1||Number(approvalResults?.[1]?.meta?.changes||0)!==1)return bad("The project approval state changed before all workflow records could be updated. Refresh the project.",409,"client_approval_conflict");
  const payout=await env.DB.prepare("SELECT id,offer_id,project_id,editor_id,amount_minor,currency,status FROM editor_payouts WHERE offer_id=?").bind(latest.offer_id).first();
  if(!payout)return bad("Project approval succeeded but payout creation needs Finance reconciliation.",500,"payout_creation_failed");
  if(payout.project_id!==project.id||payout.editor_id!==latest.editor_id||payout.offer_id!==latest.offer_id||Number(payout.amount_minor)!==Number(latest.proposed_fee_minor)||payout.currency!==latest.fee_currency)return bad("Project approval succeeded but the payout record does not match the approved editor fee. Finance reconciliation is required.",500,"payout_record_mismatch");
  await log(env,a.id,"client_project_approved","project",project.id,{quote_id:quote.id,assignment_id:latest.assignment_id,payout_id:payout.id,paid_minor:paid});
  if(!existingPayout)await log(env,a.id,"editor_payout_created","editor_payout",payout.id,{offer_id:latest.offer_id,amount_minor:payout.amount_minor,currency:payout.currency});
  return out({ok:true,status:"completed",project_code:project.public_project_code,payout_id:payout.id,payout_amount_minor:payout.amount_minor,currency:payout.currency,payout_status:payout.status,payment_status:"paid"});
 }
 if(m==="GET"&&p==="/v1/editor/payouts"){
  const a=await user(req,env,["editor"]),r=await env.DB.prepare("SELECT ep.id,ep.offer_id,ep.project_id,ep.amount_minor,ep.currency,ep.status,ep.payment_reference,ep.created_at,ep.approved_at,ep.paid_at,p.public_project_code,p.title,(SELECT id FROM payments pay WHERE pay.offer_id=ep.offer_id AND pay.payment_type='editor_payout' ORDER BY pay.created_at DESC LIMIT 1) AS payment_id FROM editor_payouts ep JOIN projects p ON p.id=ep.project_id WHERE ep.editor_id=? ORDER BY ep.created_at DESC LIMIT 100").bind(a.id).all();
  return out({ok:true,payouts:r.results||[]});
 }
 if(m==="GET"&&p.startsWith("/v1/editor/assignments/")&&p.endsWith("/submissions")){
   const a=await user(req,env,["editor"]),assignmentId=p.split("/")[4];
   const owned=await env.DB.prepare("SELECT id,status,due_at FROM assignments WHERE id=? AND editor_id=?").bind(assignmentId,a.id).first();
   if(!owned)return bad("Assignment not found for this editor.",404);
   const r=await env.DB.prepare("SELECT id,version_number,original_filename,mime_type,size_bytes,notes,qc_status,submitted_at FROM work_submissions WHERE assignment_id=? ORDER BY version_number DESC").bind(assignmentId).all();
   return out({ok:true,assignment:{id:owned.id,status:owned.status,due_at:owned.due_at},submissions:r.results||[]});
  }
  if(m==="GET"&&p==="/v1/editor/assignments"){
  const a=await user(req,env,["editor"]);
  const r=await env.DB.prepare("SELECT a.id,a.project_id,a.due_at,a.status,p.public_project_code,p.title,p.category,p.brief,o.delivery_days,(SELECT r.notes FROM client_revision_requests r WHERE r.assignment_id=a.id AND r.status IN ('open','in_progress') ORDER BY r.request_number DESC LIMIT 1) AS client_revision_notes,(SELECT r.request_number FROM client_revision_requests r WHERE r.assignment_id=a.id AND r.status IN ('open','in_progress') ORDER BY r.request_number DESC LIMIT 1) AS client_revision_number FROM assignments a JOIN projects p ON p.id=a.project_id JOIN project_offers o ON o.id=a.offer_id WHERE a.editor_id=? AND a.status IN ('active','submitted','quality_check','revision') ORDER BY a.due_at ASC").bind(a.id).all();
  return out({ok:true,assignments:r.results||[]});
 }
 if(m==="PUT"&&p.startsWith("/v1/assignments/")&&p.endsWith("/submissions")){
  if(!env.MEDIA)return bad("Private media storage is not configured.",503);
  const assignmentId=p.split("/")[3],a=await user(req,env,["editor"]);
  const assignment=await env.DB.prepare("SELECT a.id,a.project_id,a.status,p.status AS project_status FROM assignments a JOIN projects p ON p.id=a.project_id WHERE a.id=? AND a.editor_id=? AND a.status IN ('active','revision') AND p.status IN ('assigned','in_progress','revision')").bind(assignmentId,a.id).first();
  if(!assignment)return bad("Assignment or project is not active for this editor.",403);
  const size=Number(req.headers.get("content-length")||0),mime=txt(req.headers.get("content-type"),100).split(";")[0].toLowerCase();
  if(!Number.isSafeInteger(size)||size<1||size>90*1024*1024)return bad("Submission must include a valid Content-Length and be 90 MB or smaller in this staging uploader.",413);
  const allowed=["video/mp4","video/quicktime","video/x-matroska","audio/mpeg","audio/wav","audio/x-wav","image/jpeg","image/png","application/pdf","application/zip","application/octet-stream"];
  if(!allowed.includes(mime))return bad("Submission file type is not allowed.",415);
  const last=await env.DB.prepare("SELECT COALESCE(MAX(version_number),0) AS n FROM work_submissions WHERE assignment_id=?").bind(assignmentId).first(),version=Number(last.n)+1;
  const rawName=txt(req.headers.get("x-file-name"),180)||"submission.bin",name=rawName.split(/[\\/]/).pop().replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,140)||"submission.bin",submissionId=uid("sub"),key="assignments/"+assignmentId+"/submissions/"+version+"/"+submissionId+"/"+name;
  let actualSize=0;
  const limitedBody=req.body.pipeThrough(new TransformStream({
   transform(chunk,controller){
    actualSize+=chunk.byteLength;
    if(actualSize>90*1024*1024){controller.error(new Error("upload_too_large"));return;}
    controller.enqueue(chunk);
   }
  }));
  try{await env.MEDIA.put(key,limitedBody,{httpMetadata:{contentType:mime,contentDisposition:"attachment; filename*=UTF-8''"+encodeURIComponent(name)}});}
  catch(error){
   try{await env.MEDIA.delete(key);}catch(cleanupError){console.warn(JSON.stringify({event:"submission_upload_cleanup_failed",assignment_id:assignmentId,submission_id:submissionId,error:String(cleanupError?.message||cleanupError)}));}
   if(String(error?.message||"").includes("upload_too_large"))return bad("Actual submission size exceeds the 90 MB staging limit.",413,"file_too_large");
   throw error;
  }
  if(actualSize!==size){
   try{await env.MEDIA.delete(key);}catch(cleanupError){console.warn(JSON.stringify({event:"submission_upload_cleanup_failed",assignment_id:assignmentId,submission_id:submissionId,error:String(cleanupError?.message||cleanupError)}));}
   return bad("Uploaded byte count does not match Content-Length. Please retry the submission.",400,"content_length_mismatch");
  }
  let results;
  try{
   results=await env.DB.batch([
    env.DB.prepare("INSERT INTO work_submissions(id,assignment_id,submitted_by,r2_object_key,version_number,notes,qc_status,original_filename,mime_type,size_bytes) SELECT ?,a.id,?,?,?,?,'pending',?,?,? FROM assignments a JOIN projects p ON p.id=a.project_id WHERE a.id=? AND a.editor_id=? AND a.status IN ('active','revision') AND p.status IN ('assigned','in_progress','revision')").bind(submissionId,a.id,key,version,txt(req.headers.get("x-submission-notes"),2000)||null,name,mime,actualSize,assignmentId,a.id),
    env.DB.prepare("UPDATE assignments SET status='submitted' WHERE id=? AND editor_id=? AND status IN ('active','revision') AND EXISTS(SELECT 1 FROM work_submissions WHERE id=? AND assignment_id=?)").bind(assignmentId,a.id,submissionId,assignmentId),
    env.DB.prepare("UPDATE projects SET status='quality_check',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('assigned','in_progress','revision') AND EXISTS(SELECT 1 FROM work_submissions s JOIN assignments x ON x.id=s.assignment_id WHERE s.id=? AND s.assignment_id=? AND x.project_id=projects.id AND x.status='submitted')").bind(assignment.project_id,submissionId,assignmentId)
   ]);
   if(results.some((result)=>Number(result?.meta?.changes||0)!==1))throw new Error("submission_workflow_state_changed");
  }catch(error){
   try{await env.DB.prepare("DELETE FROM work_submissions WHERE id=? AND assignment_id=? AND submitted_by=?").bind(submissionId,assignmentId,a.id).run();}catch(cleanupError){console.warn(JSON.stringify({event:"submission_metadata_cleanup_failed",assignment_id:assignmentId,submission_id:submissionId,error:String(cleanupError?.message||cleanupError)}));}
   try{await env.MEDIA.delete(key);}catch(cleanupError){console.warn(JSON.stringify({event:"submission_upload_cleanup_failed",assignment_id:assignmentId,submission_id:submissionId,error:String(cleanupError?.message||cleanupError)}));}
   if(String(error?.message||"").includes("submission_workflow_state_changed"))return bad("Assignment or project state changed during submission. The uploaded file was discarded; refresh and retry.",409,"submission_state_conflict");
   throw error;
  }
  await log(env,a.id,"work_submission_uploaded","submission",submissionId,{assignment_id:assignmentId,version,size_bytes:actualSize});
  return out({ok:true,submission_id:submissionId,version,status:"pending_quality_check"},201);
 }
 if(m==="GET"&&p==="/v1/admin/submissions/pending"){
  // Staff QC visibility stays fail-closed until a staff-to-department assignment model exists.
  await user(req,env,["admin"]);
  const r=await env.DB.prepare("SELECT s.id,s.assignment_id,s.version_number,s.notes,s.submitted_at,s.original_filename,s.mime_type,s.size_bytes,a.project_id,a.editor_id,p.public_project_code,p.title,e.public_editor_code,e.display_name FROM work_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN projects p ON p.id=a.project_id JOIN editor_profiles e ON e.user_id=a.editor_id WHERE s.qc_status='pending' ORDER BY s.submitted_at ASC LIMIT 100").all();
  return out({ok:true,submissions:r.results||[]});
 }
 const qc=p.match(/^\/v1\/admin\/submissions\/([\w-]+)\/review$/);
 if(m==="POST"&&qc){
  const a=await user(req,env,["admin"]),b=await req.json(),status=b.status;
  if(!["approved","changes_requested","rejected"].includes(status))return bad("Invalid QC decision.");
  const sub=await env.DB.prepare("SELECT s.id,s.assignment_id,a.project_id FROM work_submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=? AND s.qc_status='pending'").bind(qc[1]).first();
  if(!sub)return bad("Submission is not awaiting QC.",409);
  const assignmentStatus=status==="approved"?"approved":status==="changes_requested"?"revision":"active";
  const projectStatus=status==="approved"?"client_review":status==="changes_requested"?"revision":"in_progress";
  const clientVisibleStatus=status==="approved"?"reviewing":"in_progress";
  const results=await env.DB.batch([
   env.DB.prepare("UPDATE work_submissions SET qc_status=? WHERE id=? AND qc_status='pending' AND EXISTS(SELECT 1 FROM assignments x JOIN projects p ON p.id=x.project_id WHERE x.id=work_submissions.assignment_id AND x.status='submitted' AND p.status IN ('quality_check','assigned','in_progress','revision'))").bind(status,qc[1]),
   env.DB.prepare("UPDATE assignments SET status=? WHERE id=? AND status='submitted' AND EXISTS(SELECT 1 FROM work_submissions s WHERE s.id=? AND s.assignment_id=assignments.id AND s.qc_status=?)").bind(assignmentStatus,sub.assignment_id,qc[1],status),
   env.DB.prepare("UPDATE projects SET status=?,client_visible_status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND EXISTS(SELECT 1 FROM work_submissions s JOIN assignments x ON x.id=s.assignment_id WHERE s.id=? AND x.project_id=projects.id AND s.qc_status=? AND x.status=?)").bind(projectStatus,clientVisibleStatus,sub.project_id,qc[1],status,assignmentStatus)
  ]);
  if(Number(results?.[0]?.meta?.changes||0)!==1||Number(results?.[1]?.meta?.changes||0)!==1||Number(results?.[2]?.meta?.changes||0)!==1)return bad("QC review state changed before all workflow records could be updated. Refresh the submission before retrying.",409,"qc_review_conflict");
  if(status==="approved")await env.DB.prepare("UPDATE client_revision_requests SET status='completed',resolved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),handled_by=? WHERE assignment_id=? AND status IN ('open','in_progress')").bind(a.id,sub.assignment_id).run();
  await log(env,a.id,"quality_review_completed","submission",qc[1],{status});
  return out({ok:true,status});
 }
 if(m==="GET"&&p==="/v1/admin/deposits/refunds/eligible"){
  await user(req,env,["admin"]);
  const r=await env.DB.prepare("SELECT p.id AS payment_id,p.amount_minor,p.currency,p.provider_payment_id,p.created_at AS paid_at,o.id AS offer_id,pr.id AS project_id,pr.public_project_code,pr.title,e.display_name,e.public_editor_code,s.id AS approved_submission_id,s.submitted_at AS quality_approved_at FROM payments p JOIN project_offers o ON o.id=p.offer_id JOIN projects pr ON pr.id=o.project_id JOIN editor_profiles e ON e.user_id=p.user_id JOIN assignments a ON a.offer_id=o.id AND a.editor_id=p.user_id JOIN work_submissions s ON s.assignment_id=a.id AND s.qc_status='approved' WHERE p.payment_type='editor_security_deposit' AND p.status='succeeded' AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds x WHERE x.payment_id=p.id) GROUP BY p.id ORDER BY s.submitted_at ASC LIMIT 100").all();
  return out({ok:true,eligible:r.results||[]});
 }
 if(m==="GET"&&p==="/v1/editor/deposit-refunds"){
  const a=await user(req,env,["editor"]);
  const r=await env.DB.prepare("SELECT r.id,r.amount_minor,r.currency,r.status,r.provider_refund_id,r.created_at,r.updated_at,pr.public_project_code,pr.title FROM editor_deposit_refunds r JOIN payments p ON p.id=r.payment_id JOIN projects pr ON pr.id=p.project_id WHERE r.editor_id=? ORDER BY r.created_at DESC LIMIT 100").bind(a.id).all();
  return out({ok:true,refunds:r.results||[]});
 }
 const refundMatch=p.match(/^\/v1\/admin\/deposits\/([\w-]+)\/refund$/);
 if(m==="POST"&&refundMatch){
  const a=await user(req,env,["admin"]);
  if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||(env.ENVIRONMENT==="staging"&&!String(env.RAZORPAY_KEY_ID).startsWith("rzp_test_")))return bad("Razorpay Test Mode credentials are required on the staging Worker.",503,"test_mode_required");
  const payment=await env.DB.prepare("SELECT p.id,p.user_id,p.project_id,p.offer_id,p.amount_minor,p.currency,p.provider_payment_id,p.status,pr.public_project_code,pr.title FROM payments p JOIN projects pr ON pr.id=p.project_id WHERE p.id=? AND p.payment_type='editor_security_deposit' AND p.provider='razorpay'").bind(refundMatch[1]).first();
  if(!payment)return bad("Security deposit payment not found.",404);
  if(payment.status!=="succeeded"||!payment.provider_payment_id)return bad("Only a captured and verified security deposit can be refunded.",409);
  const approved=await env.DB.prepare("SELECT s.id FROM assignments x JOIN work_submissions s ON s.assignment_id=x.id WHERE x.offer_id=? AND x.editor_id=? AND x.project_id=? AND s.qc_status='approved' ORDER BY s.submitted_at DESC LIMIT 1").bind(payment.offer_id,payment.user_id,payment.project_id).first();
  if(!approved)return bad("Refund is locked until CSA quality approval is recorded for this project.",409,"quality_approval_required");
  const refundId=uid("rfd"),idempotencyKey=crypto.randomUUID();
  try{
   await env.DB.prepare("INSERT INTO editor_deposit_refunds(id,payment_id,editor_id,project_id,amount_minor,currency,idempotency_key,status,requested_by) VALUES(?,?,?,?,?,?,?,'requesting',?)").bind(refundId,payment.id,payment.user_id,payment.project_id,payment.amount_minor,payment.currency,idempotencyKey,a.id).run();
  }catch(e){return bad("A refund request already exists for this deposit. Check its status before taking any further action.",409,"refund_already_requested");}
  const auth="Basic "+btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET);
  let response,payload;
  try{
   response=await fetch("https://api.razorpay.com/v1/payments/"+encodeURIComponent(payment.provider_payment_id)+"/refund",{method:"POST",headers:{Authorization:auth,"Content-Type":"application/json","X-Refund-Idempotency":idempotencyKey},body:JSON.stringify({amount:payment.amount_minor,notes:{csa_project_code:payment.public_project_code,csa_payment_id:payment.id,csa_reason:"Security deposit refund after CSA quality approval"}})});
  }catch(e){
   const detail=JSON.stringify({stage:"refund_request",error:txt(String(e),1000),idempotency_key:idempotencyKey});
   await env.DB.prepare("UPDATE editor_deposit_refunds SET status='unknown',provider_response=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='requesting'").bind(detail,refundId).run();
   await log(env,a.id,"editor_deposit_refund_unknown","deposit_refund",refundId,{payment_id:payment.id});
   return bad("Razorpay response was interrupted. Refund status is unknown; reconcile in Razorpay before any retry.",502,"refund_status_unknown");
  }
  payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload.id){
   const uncertain=response.status===409||response.status>=500;
   const next=uncertain?"unknown":"failed";
   await env.DB.prepare("UPDATE editor_deposit_refunds SET status=?,provider_response=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='requesting'").bind(next,JSON.stringify({http_status:response.status,response:payload,idempotency_key:idempotencyKey}).slice(0,3000),refundId).run();
   await log(env,a.id,"editor_deposit_refund_"+next,"deposit_refund",refundId,{payment_id:payment.id,http_status:response.status});
   return bad(uncertain?"Razorpay response is uncertain. Reconcile the same refund in Razorpay before any retry.":"Razorpay rejected the refund. Review the provider response before creating any new request.",502,uncertain?"refund_status_unknown":"refund_provider_rejected");
  }
  const providerMatches=payload.payment_id===payment.provider_payment_id&&Number(payload.amount)===Number(payment.amount_minor)&&String(payload.currency||"").toUpperCase()===String(payment.currency||"").toUpperCase();
  if(!providerMatches){
   await env.DB.prepare("UPDATE editor_deposit_refunds SET provider_refund_id=?,status='unknown',provider_response=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='requesting' AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=? AND other.id<>editor_deposit_refunds.id) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=?)").bind(payload.id,JSON.stringify({reason:"Razorpay refund response did not match the full deposit.",payment_id:payload.payment_id??null,amount:payload.amount??null,currency:payload.currency??null}).slice(0,3000),refundId,payload.id,payload.id).run();
   await log(env,a.id,"editor_deposit_refund_unknown","deposit_refund",refundId,{payment_id:payment.id,provider_refund_id:payload.id});
   return bad("Razorpay returned a refund response that did not match the full deposit. Status is unknown; reconcile in Razorpay before any retry.",502,"refund_response_mismatch");
  }
  const refundStatus=["processed","pending"].includes(payload.status)?payload.status:"pending";
  const providerResponse=JSON.stringify(payload).slice(0,3000);
  const saved=await env.DB.prepare("UPDATE editor_deposit_refunds SET provider_refund_id=COALESCE(provider_refund_id,?),status=CASE WHEN status='processed' THEN status WHEN status='failed' THEN status ELSE ? END,provider_response=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('requesting','pending','unknown','processed','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=? AND other.id<>editor_deposit_refunds.id) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=?)").bind(payload.id,refundStatus,providerResponse,refundId,payload.id,payload.id,payload.id).run();
  const persistedRefund=await env.DB.prepare("SELECT provider_refund_id,status,amount_minor,currency FROM editor_deposit_refunds WHERE id=?").bind(refundId).first();
  if(!persistedRefund||persistedRefund.provider_refund_id!==payload.id||Number(persistedRefund.amount_minor)!==Number(payment.amount_minor)||String(persistedRefund.currency).toUpperCase()!==String(payment.currency).toUpperCase()){
   await log(env,a.id,"editor_deposit_refund_conflict","deposit_refund",refundId,{payment_id:payment.id,provider_refund_id:payload.id});
   return bad("Razorpay accepted the refund but CSA could not confirm the matching refund record. Finance reconciliation is required.",409,"refund_persistence_conflict");
  }
  const finalStatus=persistedRefund.status;
  if(finalStatus==="processed"){
   await env.DB.batch([
    env.DB.prepare("UPDATE payments SET status='refunded',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('succeeded','refunded')").bind(payment.id),
    env.DB.prepare("INSERT OR IGNORE INTO deposit_ledger(id,editor_id,project_id,offer_id,payment_id,entry_type,amount_minor,currency,notes,created_by) VALUES(?,?,?,?,?,'deposit_refunded',?,?,?,?)").bind(uid("dep"),payment.user_id,payment.project_id,payment.offer_id,payment.id,payment.amount_minor,payment.currency,"Full security deposit refunded after CSA quality approval; Razorpay refund "+payload.id,a.id)
   ]);
   const [persistedPayment,ledger]=await Promise.all([
    env.DB.prepare("SELECT status FROM payments WHERE id=?").bind(payment.id).first(),
    env.DB.prepare("SELECT amount_minor,currency,editor_id,project_id,offer_id FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_refunded' LIMIT 1").bind(payment.id).first()
   ]);
   if(persistedPayment?.status!=="refunded"||!ledger||Number(ledger.amount_minor)!==Number(payment.amount_minor)||String(ledger.currency).toUpperCase()!==String(payment.currency).toUpperCase()||ledger.editor_id!==payment.user_id||ledger.project_id!==payment.project_id||ledger.offer_id!==payment.offer_id){
    await log(env,a.id,"editor_deposit_refund_ledger_conflict","deposit_refund",refundId,{payment_id:payment.id,provider_refund_id:payload.id});
    return bad("Razorpay processed the refund but payment or deposit ledger verification failed. Finance reconciliation is required.",409,"refund_ledger_conflict");
   }
  }
  await log(env,a.id,"editor_deposit_refund_initiated","deposit_refund",refundId,{payment_id:payment.id,provider_refund_id:payload.id,status:finalStatus});
  return out({ok:true,refund_id:refundId,provider_refund_id:payload.id,status:finalStatus,amount_minor:payment.amount_minor,currency:payment.currency});
 }
 const fileMatch=p.match(/^\/v1\/files\/([\w-]+)$/);
 if(m==="GET"&&fileMatch){
  if(!env.MEDIA&&!env.LEGACY_VIDEO_BUCKET)return bad("Private media storage is not configured.",503);
  // Staff file access stays fail-closed until per-user project/department grants are implemented.
  const a=await user(req,env,["client","editor","admin"]);
  let file=await env.DB.prepare("SELECT f.id,f.project_id,f.uploaded_by,f.r2_object_key,f.original_filename,f.mime_type,f.size_bytes,f.access_scope,p.client_id,'source' AS kind FROM project_files f JOIN projects p ON p.id=f.project_id WHERE f.id=?").bind(fileMatch[1]).first();
  if(!file)file=await env.DB.prepare("SELECT s.id,a.project_id,s.submitted_by AS uploaded_by,s.r2_object_key,s.original_filename,s.mime_type,s.size_bytes,'admin_only' AS access_scope,p.client_id,'submission' AS kind,s.qc_status,a.editor_id FROM work_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN projects p ON p.id=a.project_id WHERE s.id=?").bind(fileMatch[1]).first();
  if(!file)return bad("File not found.",404);
  if(a.role==="admin"){if(!globalAdminCan(a,file.kind==="submission"?"content.manage":"projects.manage"))return bad("Your Global admin role cannot access this file type.",403);if(a.source_role!=="super_admin"){if(!a.source_admin_id)return bad("Department access is not configured for this admin.",403,"department_access_missing");const scope=await env.DB.prepare("SELECT 1 AS ok FROM project_department_routes dr JOIN global_admin_department_access da ON da.department_id=dr.department_id JOIN global_departments d ON d.id=dr.department_id WHERE dr.project_id=? AND da.source_admin_id=? AND d.status='active' LIMIT 1").bind(file.project_id,a.source_admin_id).first();if(!scope)return bad("This file belongs to a project outside your department access.",403,"department_scope_denied");}}
  let eligibleAssignment=false;
  if(a.role==="editor"){
   const assignment=await env.DB.prepare("SELECT id FROM assignments WHERE project_id=? AND editor_id=? AND status IN ('active','submitted','quality_check','revision','approved','completed')").bind(file.project_id,a.id).first();
   eligibleAssignment=!!assignment;
  }
  const allowed=canDownloadPrivateFile(a,file,eligibleAssignment);
  if(!allowed)return bad("You do not have permission to access this file.",403);
  const legacyObject=file.r2_object_key.startsWith("legacyvideo/");
  const object=legacyObject?await env.LEGACY_VIDEO_BUCKET?.get(file.r2_object_key.slice("legacyvideo/".length)):await env.MEDIA?.get(file.r2_object_key);if(!object)return bad("Stored object is missing.",404);
  return new Response(object.body,{status:200,headers:{"content-type":file.mime_type||"application/octet-stream","content-length":String(file.size_bytes||object.size||0),"content-disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(file.original_filename||"download"),"x-content-type-options":"nosniff","cache-control":"private, no-store"}});
 }

 // Tender, editor bidding, Super Admin pricing and client quote lifecycle.
 if(m==="GET"&&p==="/v1/admin/pricing-policy"){
  const a=await user(req,env,["admin"]);if(a.source_role!=="super_admin")return bad("Only Super Admin can manage CSA pricing policy.",403);
  const r=await env.DB.prepare("SELECT currency,margin_bps,minimum_margin_minor,client_advance_bps,status,updated_at FROM csa_pricing_policies ORDER BY currency").all();return out({ok:true,policies:r.results||[]});
 }
 if(m==="POST"&&p==="/v1/admin/pricing-policy"){
  const a=await user(req,env,["admin"]);if(a.source_role!=="super_admin")return bad("Only Super Admin can change CSA pricing policy.",403);
  const b=await req.json(),currency=txt(b.currency,3).toUpperCase(),bps=b.margin_bps,min=amt(b.minimum_margin_minor??0),advance=b.client_advance_bps===undefined||b.client_advance_bps===null||b.client_advance_bps===""?null:Number(b.client_advance_bps);
  if(!/^[A-Z]{3}$/.test(currency)||!Number.isInteger(bps)||bps<0||bps>10000||min===null||(advance!==null&&(!Number.isInteger(advance)||advance<1||advance>10000)))return bad("Valid currency, markup basis points, minimum markup and optional advance percentage (1–100%) are required.");
  await env.DB.prepare("INSERT INTO csa_pricing_policies(currency,margin_bps,minimum_margin_minor,client_advance_bps,status,updated_by) VALUES(?,?,?,?,'active',?) ON CONFLICT(currency) DO UPDATE SET margin_bps=excluded.margin_bps,minimum_margin_minor=excluded.minimum_margin_minor,client_advance_bps=excluded.client_advance_bps,status='active',updated_by=excluded.updated_by,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(currency,bps,min,advance,a.id).run();
  await log(env,a.id,"csa_pricing_policy_updated","pricing_policy",currency,{margin_bps:bps,minimum_margin_minor:min,client_advance_bps:advance});return out({ok:true,currency,margin_bps:bps,minimum_margin_minor:min,client_advance_bps:advance,status:"active"});
 }
 if(m==="GET"&&p==="/v1/admin/tenders"){
  const a=await user(req,env,["admin"]);if(!a.source_admin_id)return bad("Department access is not configured.",403);
  const r=await env.DB.prepare("SELECT t.id,t.project_id,t.title,t.scope_summary,t.bid_deadline,t.status,t.published_at,p.public_project_code,p.title AS project_title,p.category,p.budget_currency,(SELECT COUNT(*) FROM editor_tender_bids b WHERE b.tender_id=t.id AND b.status IN ('submitted','shortlisted')) AS bid_count FROM project_tenders t JOIN projects p ON p.id=t.project_id WHERE EXISTS(SELECT 1 FROM project_department_routes dr JOIN global_admin_department_access da ON da.department_id=dr.department_id WHERE dr.project_id=p.id AND dr.route_key='tender' AND da.source_admin_id=?) ORDER BY t.created_at DESC LIMIT 100").bind(a.source_admin_id).all();
  return out({ok:true,tenders:r.results||[]});
 }
 const tenderDraft=p.match(/^\/v1\/admin\/projects\/([\w-]+)\/tender$/);
 if(m==="POST"&&tenderDraft){
  const a=await user(req,env,["admin"]),b=await req.json(),pr=await env.DB.prepare("SELECT id,title FROM projects WHERE id=?").bind(tenderDraft[1]).first();if(!pr)return bad("Application not found.",404);
  const countryBlock=await projectCountryFeatureBlock(env,pr.id,"orders");if(countryBlock)return countryBlock;const access=await env.DB.prepare("SELECT 1 AS ok FROM project_department_routes dr JOIN global_admin_department_access da ON da.department_id=dr.department_id WHERE dr.project_id=? AND dr.route_key='tender' AND da.source_admin_id=?").bind(pr.id,a.source_admin_id).first();if(!access)return bad("Operations & Events tender access is required.",403);
  const title=txt(b.title,180)||pr.title,scope=txt(b.scope_summary,8000),deadline=txt(b.bid_deadline,40);
  if(!scope||!deadline||!Number.isFinite(Date.parse(deadline))||Date.parse(deadline)<=Date.now())return bad("Tender scope and future bid deadline are required.");
  const oldTender=await env.DB.prepare("SELECT id,status FROM project_tenders WHERE project_id=?").bind(pr.id).first();if(oldTender&&oldTender.status!=="draft")return bad("Only a draft tender can be edited.",409);
  const id=oldTender?.id||uid("tnd");
  await env.DB.prepare("INSERT INTO project_tenders(id,project_id,title,scope_summary,bid_deadline,status) VALUES(?,?,?,?,?,'draft') ON CONFLICT(project_id) DO UPDATE SET title=excluded.title,scope_summary=excluded.scope_summary,bid_deadline=excluded.bid_deadline,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,pr.id,title,scope,deadline).run();
  await log(env,a.id,"tender_draft_saved","tender",id,{project_id:pr.id});return out({ok:true,tender_id:id,status:"draft"},201);
 }
 const ta=p.match(/^\/v1\/admin\/tenders\/([\w-]+)\/(publish|close|award|quote)$/);
 if(ta){
  const a=await user(req,env,["admin"]),id=ta[1],action=ta[2],t=await env.DB.prepare("SELECT t.*,p.client_id,p.budget_currency FROM project_tenders t JOIN projects p ON p.id=t.project_id WHERE t.id=?").bind(id).first();if(!t)return bad("Tender not found.",404);
  const access=await env.DB.prepare("SELECT 1 AS ok FROM project_department_routes dr JOIN global_admin_department_access da ON da.department_id=dr.department_id WHERE dr.project_id=? AND dr.route_key='tender' AND da.source_admin_id=?").bind(t.project_id,a.source_admin_id).first();if(!access)return bad("Operations & Events department access is required.",403);if(action!=="close"){const countryBlock=await projectCountryFeatureBlock(env,t.project_id,"orders");if(countryBlock)return countryBlock;}
  if(action==="publish"){if(t.status!=="draft"||Date.parse(t.bid_deadline)<=Date.now())return bad("Only a draft tender with a future deadline can be published.",409);await env.DB.prepare("UPDATE project_tenders SET status='published',published_by=?,published_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='draft'").bind(a.id,id).run();await log(env,a.id,"tender_published","tender",id);return out({ok:true,status:"published"});}
  if(action==="close"){if(t.status!=="published")return bad("Only a published tender can be closed.",409);await env.DB.prepare("UPDATE project_tenders SET status='closed',closed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='published'").bind(id).run();await log(env,a.id,"tender_closed","tender",id);return out({ok:true,status:"closed"});}
  if(action==="award"){
   if(t.status!=="closed")return bad("Close the tender before awarding a bid.",409);const b=await req.json(),bid=await env.DB.prepare("SELECT id,editor_id,bid_amount_minor,currency,delivery_days FROM editor_tender_bids WHERE id=? AND tender_id=? AND status IN ('submitted','shortlisted')").bind(txt(b.bid_id,100),id).first();
   if(!bid)return bad("Selected bid is not eligible.",404);if(bid.currency!==t.budget_currency)return bad("Bid currency must match application currency.",409);
   await env.DB.batch([env.DB.prepare("UPDATE editor_tender_bids SET status=CASE WHEN id=? THEN 'won' ELSE 'rejected' END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE tender_id=? AND status IN ('submitted','shortlisted')").bind(bid.id,id),env.DB.prepare("UPDATE project_tenders SET status='awarded',awarded_bid_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='closed'").bind(bid.id,id)]);
   await log(env,a.id,"tender_bid_awarded","tender",id,{bid_id:bid.id});return out({ok:true,status:"awarded",winning_bid:bid,next_step:"create_client_quote_and_send_managed_editor_offer"});
  }
  if(action==="quote"){
   if(t.status!=="awarded"||!t.awarded_bid_id)return bad("Award a bid before creating a client quote.",409);
   const policy=await env.DB.prepare("SELECT margin_bps,minimum_margin_minor,status FROM csa_pricing_policies WHERE currency=?").bind(t.budget_currency).first();if(!policy||policy.status!=="active"||policy.margin_bps===null)return bad("CSA pricing policy is not configured for "+t.budget_currency+". Super Admin must configure it first.",409,"pricing_policy_unconfigured");
   const bid=await env.DB.prepare("SELECT id,bid_amount_minor,currency FROM editor_tender_bids WHERE id=? AND status='won'").bind(t.awarded_bid_id).first();if(!bid||bid.currency!==t.budget_currency)return bad("Winning bid currency mismatch.",409);
   const markup=Math.max(Math.ceil(bid.bid_amount_minor*policy.margin_bps/10000),policy.minimum_margin_minor),total=bid.bid_amount_minor+markup,qid=uid("quo"),validUntil=new Date(Date.now()+7*86400000).toISOString();
   await env.DB.batch([env.DB.prepare("UPDATE client_quotes SET status='superseded',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE project_id=? AND status IN ('draft','sent')").bind(t.project_id),env.DB.prepare("INSERT INTO client_quotes(id,project_id,tender_id,winning_bid_id,client_id,base_cost_minor,margin_minor,total_amount_minor,currency,pricing_margin_bps,status,valid_until,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,'draft',?,?)").bind(qid,t.project_id,id,bid.id,t.client_id,bid.bid_amount_minor,markup,total,t.budget_currency,policy.margin_bps,validUntil,a.id),env.DB.prepare("INSERT INTO client_quote_events(id,quote_id,actor_user_id,event_type,details_json) VALUES(?,?,?,'created',?)").bind(uid("qev"),qid,a.id,JSON.stringify({margin_bps:policy.margin_bps,base_cost_minor:bid.bid_amount_minor,margin_minor:markup,total_amount_minor:total}))]);
   await log(env,a.id,"client_quote_created","client_quote",qid,{project_id:t.project_id});return out({ok:true,quote_id:qid,status:"draft",base_cost_minor:bid.bid_amount_minor,margin_minor:markup,total_amount_minor:total,currency:t.budget_currency,valid_until:validUntil});
  }
 }
 if(m==="POST"&&/^\/v1\/admin\/quotes\/[\w-]+\/send$/.test(p)){
  const a=await user(req,env,["admin"]),id=p.split("/")[4],q=await env.DB.prepare("SELECT id,status,project_id FROM client_quotes WHERE id=?").bind(id).first();if(!q||q.status!=="draft")return bad("Only a draft quote can be sent.",409);const countryBlock=await projectCountryFeatureBlock(env,q.project_id,"orders");if(countryBlock)return countryBlock;const access=await env.DB.prepare("SELECT 1 AS ok FROM project_department_routes dr JOIN global_admin_department_access da ON da.department_id=dr.department_id WHERE dr.project_id=? AND dr.route_key='tender' AND da.source_admin_id=?").bind(q.project_id,a.source_admin_id).first();if(!access)return bad("Tender department access is required to send this quote.",403);
  await env.DB.batch([env.DB.prepare("UPDATE client_quotes SET status='sent',sent_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(id),env.DB.prepare("INSERT INTO client_quote_events(id,quote_id,actor_user_id,event_type) VALUES(?,?,?,'sent')").bind(uid("qev"),id,a.id)]);await log(env,a.id,"client_quote_sent","client_quote",id);return out({ok:true,status:"sent"});
 }
 if(m==="GET"&&p==="/v1/editor/tenders"){
  const a=await user(req,env,["editor"]),r=await env.DB.prepare("SELECT t.id,t.title,t.scope_summary,t.bid_deadline,p.public_project_code,p.category,p.budget_currency,p.preferred_deadline,p.priority FROM project_tenders t JOIN projects p ON p.id=t.project_id WHERE t.status='published' AND t.bid_deadline>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND NOT EXISTS(SELECT 1 FROM editor_tender_bids b WHERE b.tender_id=t.id AND b.editor_id=?) ORDER BY t.bid_deadline LIMIT 100").bind(a.id).all();return out({ok:true,tenders:r.results||[]});
 }
 const eb=p.match(/^\/v1\/editor\/tenders\/([\w-]+)\/bids$/);
 if(m==="POST"&&eb){
  const a=await user(req,env,["editor"]),b=await req.json(),t=await env.DB.prepare("SELECT t.id,t.project_id,t.status,t.bid_deadline,p.budget_currency FROM project_tenders t JOIN projects p ON p.id=t.project_id WHERE t.id=?").bind(eb[1]).first();
  if(!t||t.status!=="published"||Date.parse(t.bid_deadline)<=Date.now())return bad("Tender is not open for bidding.",409);const countryBlock=await projectCountryFeatureBlock(env,t.project_id,"orders",a.id);if(countryBlock)return countryBlock;
  const amount=amt(b.bid_amount_minor),currency=txt(b.currency,3).toUpperCase();if(!amount||currency!==t.budget_currency||!Number.isInteger(b.delivery_days)||b.delivery_days<1||b.delivery_days>365)return bad("Positive bid, matching currency and delivery days (1–365) are required.");
  const id=uid("bid");await env.DB.prepare("INSERT INTO editor_tender_bids(id,tender_id,project_id,editor_id,bid_amount_minor,currency,delivery_days,proposal) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(tender_id,editor_id) DO UPDATE SET bid_amount_minor=excluded.bid_amount_minor,currency=excluded.currency,delivery_days=excluded.delivery_days,proposal=excluded.proposal,status='submitted',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,t.id,t.project_id,a.id,amount,currency,b.delivery_days,txt(b.proposal,3000)||null).run();await log(env,a.id,"editor_tender_bid_submitted","tender",t.id,{amount_minor:amount,currency});return out({ok:true,status:"submitted"});
 }
 if(m==="GET"&&p==="/v1/admin/tenders/bids"){
  const a=await user(req,env,["admin"]),tenderId=txt(new URL(req.url).searchParams.get("tender_id"),100);if(!tenderId)return bad("Tender ID is required.");
  const access=await env.DB.prepare("SELECT 1 AS ok FROM project_department_routes dr JOIN global_admin_department_access da ON da.department_id=dr.department_id WHERE dr.project_id=(SELECT project_id FROM project_tenders WHERE id=?) AND dr.route_key='tender' AND da.source_admin_id=?").bind(tenderId,a.source_admin_id).first();if(!access)return bad("Tender department access denied.",403);
  const r=await env.DB.prepare("SELECT b.id,b.bid_amount_minor,b.currency,b.delivery_days,b.proposal,b.status,b.submitted_at,e.display_name,e.public_editor_code,e.country,e.languages_json,e.specializations_json FROM editor_tender_bids b JOIN editor_profiles e ON e.user_id=b.editor_id WHERE b.tender_id=? ORDER BY b.bid_amount_minor ASC,b.submitted_at ASC").bind(tenderId).all();return out({ok:true,bids:r.results||[]});
 }
 if(m==="GET"&&p==="/v1/client/quotes"){
  const a=await user(req,env,["client"]),r=await env.DB.prepare("SELECT q.id,q.project_id,q.base_cost_minor,q.margin_minor,q.total_amount_minor,q.currency,q.status,q.payment_status,q.valid_until,q.created_at,q.sent_at,COALESCE((SELECT SUM(pay.amount_minor) FROM payments pay WHERE pay.quote_id=q.id AND pay.payment_type IN ('client_advance','client_balance') AND pay.status='succeeded'),0) AS paid_minor,MAX(0,q.total_amount_minor-COALESCE((SELECT SUM(pay.amount_minor) FROM payments pay WHERE pay.quote_id=q.id AND pay.payment_type IN ('client_advance','client_balance') AND pay.status='succeeded'),0)) AS balance_due_minor,p.public_project_code,p.title FROM client_quotes q JOIN projects p ON p.id=q.project_id WHERE q.client_id=? AND q.status IN ('sent','accepted','rejected','expired') ORDER BY q.created_at DESC").bind(a.id).all();return out({ok:true,quotes:r.results||[]});
 }
 const qd=p.match(/^\/v1\/client\/quotes\/([\w-]+)\/decision$/);
 if(m==="POST"&&qd){
  const a=await user(req,env,["client"]),b=await req.json(),status=b.decision==="accept"?"accepted":b.decision==="reject"?"rejected":null;if(!status)return bad("Decision must be accept or reject.");
  const q=await env.DB.prepare("SELECT id,status,valid_until FROM client_quotes WHERE id=? AND client_id=?").bind(qd[1],a.id).first();if(!q||q.status!=="sent")return bad("Quote is not available for a decision.",404);
  if(q.valid_until&&Date.parse(q.valid_until)<=Date.now()){
   const expired=await env.DB.prepare("UPDATE client_quotes SET status='expired',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND client_id=? AND status='sent' AND valid_until IS NOT NULL AND valid_until<=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(q.id,a.id).run();
   if(Number(expired.meta?.changes||0)===1){try{await env.DB.prepare("INSERT INTO client_quote_events(id,quote_id,actor_user_id,event_type) VALUES(?,?,?,'expired')").bind(uid("qev"),q.id,a.id).run();}catch(e){await log(env,a.id,"client_quote_expiry_audit_failed","client_quote",q.id);return bad("Quotation expiry was saved but its audit event needs reconciliation.",409,"quote_expiry_audit_conflict");}}
   return bad("Quote has expired or its status changed. Refresh the quotation.",409,"quote_expired_or_changed");
  }
  const decided=await env.DB.prepare("UPDATE client_quotes SET status=?,client_decision_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND client_id=? AND status='sent' AND (valid_until IS NULL OR valid_until>strftime('%Y-%m-%dT%H:%M:%fZ','now'))").bind(status,q.id,a.id).run();
  if(Number(decided.meta?.changes||0)!==1)return bad("This quotation decision was already recorded or changed concurrently. Refresh the quotation before retrying.",409,"quote_decision_conflict");
  try{await env.DB.prepare("INSERT INTO client_quote_events(id,quote_id,actor_user_id,event_type) VALUES(?,?,?,?)").bind(uid("qev"),q.id,a.id,status).run();}
  catch(e){await log(env,a.id,"client_quote_decision_audit_failed","client_quote",q.id,{decision:status});return bad("The quotation decision was saved, but its audit event needs reconciliation.",409,"quote_decision_audit_conflict");}
  await log(env,a.id,"client_quote_"+status,"client_quote",q.id);return out({ok:true,status,next_step:status==="accepted"?"client_payment_checkout":"none"});
 }

 // Client quote checkout: staging is explicitly restricted to Razorpay Test Mode.
 const clientCheckout=p.match(/^\/v1\/client\/quotes\/([\w-]+)\/checkout$/);
 if(m==="POST"&&clientCheckout){
  const a=await user(req,env,["client"]),quote=await env.DB.prepare("SELECT id,project_id,total_amount_minor,currency,status,payment_status,valid_until FROM client_quotes WHERE id=? AND client_id=?").bind(clientCheckout[1],a.id).first();
  if(!quote||quote.status!=="accepted")return bad("Accept the client quotation before making payment.",409);
  if(quote.valid_until&&Date.parse(quote.valid_until)<=Date.now())return bad("This quotation has expired.",409);const countryBlock=await projectCountryFeatureBlock(env,quote.project_id,"payments");if(countryBlock)return countryBlock;
  if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_KEY_ID.startsWith("rzp_test_"))return bad("Client checkout is locked until Razorpay Test Mode credentials are confirmed on the staging Worker.",503,"test_mode_required");
  const policy=await env.DB.prepare("SELECT client_advance_bps,status FROM csa_pricing_policies WHERE currency=?").bind(quote.currency).first();
  if(!policy||policy.status!=="active"||!Number.isInteger(policy.client_advance_bps))return bad("Client advance percentage is not configured by Super Admin for this currency.",409,"client_payment_policy_unconfigured");
  const paidRow=await env.DB.prepare("SELECT COALESCE(SUM(amount_minor),0) AS paid FROM payments WHERE quote_id=? AND payment_type IN ('client_advance','client_balance') AND status='succeeded'").bind(quote.id).first(),paid=Number(paidRow?.paid||0),remaining=quote.total_amount_minor-paid;
  if(paid>Number(quote.total_amount_minor))return bad("Existing client payments exceed the quotation total. Finance reconciliation is required before another checkout.",409,"quote_payment_overpayment");
  if(remaining<=0){await env.DB.prepare("UPDATE client_quotes SET payment_status='paid' WHERE id=?").bind(quote.id).run();return out({ok:true,already_paid:true,payment_status:"paid"});}
  const type=paid===0?"client_advance":"client_balance",amount=paid===0?Math.min(remaining,Math.max(1,Math.ceil(quote.total_amount_minor*policy.client_advance_bps/10000))):remaining;
  
  const idem="client-quote:"+quote.id+":"+type;
  const legacyPrior=await env.DB.prepare("SELECT id,provider_order_id,amount_minor,currency,status FROM payments WHERE quote_id=? AND payment_type=? AND status IN ('created','pending') ORDER BY created_at DESC LIMIT 1").bind(quote.id,type).first();
  if(legacyPrior){if(legacyPrior.provider_order_id)return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:legacyPrior.provider_order_id,amount:legacyPrior.amount_minor,currency:legacyPrior.currency,payment_id:legacyPrior.id,payment_stage:type});return bad("An earlier payment order is awaiting reconciliation. Do not create another order.",409,"payment_order_reconciliation_required");}
  const prior=await env.DB.prepare("SELECT id,provider_order_id,amount_minor,currency,status FROM payments WHERE idempotency_key=?").bind(idem).first();
  if(prior){if(prior.provider_order_id&&["created","pending"].includes(prior.status))return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:prior.provider_order_id,amount:prior.amount_minor,currency:prior.currency,payment_id:prior.id,payment_stage:type});return bad("A previous checkout attempt is pending or failed and requires provider reconciliation before retry.",409,"payment_order_reconciliation_required");}
  const paymentId=uid("pay");
  try{const reservation=await env.DB.prepare("INSERT INTO payments(id,user_id,project_id,offer_id,payment_type,amount_minor,currency,provider,provider_order_id,idempotency_key,status,quote_id) SELECT ?,?,?,NULL,?,?,?,'razorpay',NULL,?,'created',? WHERE EXISTS(SELECT 1 FROM client_quotes WHERE id=? AND client_id=? AND status='accepted' AND (valid_until IS NULL OR valid_until>strftime('%Y-%m-%dT%H:%M:%fZ','now')))").bind(paymentId,a.id,quote.project_id,type,amount,quote.currency,idem,quote.id,quote.id,a.id).run();if(Number(reservation.meta?.changes||0)!==1)return bad("Quotation is no longer accepted or has expired. Refresh the quotation before checkout.",409,"quote_not_payable");}
  catch(e){
   if(!String(e.message||"").includes("UNIQUE"))throw e;
   const raced=await env.DB.prepare("SELECT id,provider_order_id,amount_minor,currency,status FROM payments WHERE idempotency_key=?").bind(idem).first();
   if(raced&&raced.provider_order_id&&["created","pending"].includes(raced.status)&&Number(raced.amount_minor)===Number(amount)&&String(raced.currency).toUpperCase()===String(quote.currency).toUpperCase())return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:raced.provider_order_id,amount:raced.amount_minor,currency:raced.currency,payment_id:raced.id,payment_stage:type});
   return bad("A concurrent checkout already reserved this quotation payment. Reconcile its provider order before retrying.",409,"payment_order_reservation_conflict");
  }
  let orderRes;try{orderRes=await fetch("https://api.razorpay.com/v1/orders",{method:"POST",headers:{Authorization:"Basic "+btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET),"content-type":"application/json"},body:JSON.stringify({amount,currency:quote.currency,receipt:paymentId.slice(0,40),notes:{quote_id:quote.id,project_id:quote.project_id,payment_type:type}})});}catch{await log(env,a.id,"client_quote_payment_order_unknown","payment",paymentId,{quote_id:quote.id,payment_type:type});return bad("Razorpay order response is uncertain. The payment reservation is locked for reconciliation; do not retry.",503,"payment_order_creation_unknown");}
  const order=await orderRes.json().catch(()=>({}));
  if(!orderRes.ok||!order.id||order.amount!==amount||String(order.currency).toUpperCase()!==quote.currency){await env.DB.prepare("UPDATE payments SET status='failed',provider_order_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='created'").bind(order.id||null,paymentId).run();return bad("Razorpay test order creation failed or amount/currency mismatch. Reconcile the failed attempt before retrying.",502,"razorpay_order_failed");}
  const linked=await env.DB.prepare("UPDATE payments SET provider_order_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='created' AND provider_order_id IS NULL").bind(order.id,paymentId).run();
  if(!linked.meta?.changes)return bad("Payment order reservation changed unexpectedly. Reconcile before retrying.",409,"payment_order_reservation_conflict");
  await log(env,a.id,"client_quote_payment_order_created","payment",paymentId,{quote_id:quote.id,payment_type:type,amount_minor:amount});
  return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:order.id,amount:order.amount,currency:order.currency,payment_id:paymentId,payment_stage:type,checkout_name:"CSA Global",description:type==="client_advance"?"Client quotation advance":"Client quotation balance"},201);

 }
 if(m==="POST"&&p==="/v1/client/payments/razorpay/verify"){
  const a=await user(req,env,["client"]),b=await req.json(),orderId=txt(b.razorpay_order_id,100),paymentId=txt(b.razorpay_payment_id,100),signature=txt(b.razorpay_signature,200);
  if(!orderId||!paymentId||!signature||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_KEY_ID?.startsWith("rzp_test_"))return bad("Test-mode payment verification details are missing.",503);
  const record=await env.DB.prepare("SELECT * FROM payments WHERE provider_order_id=? AND user_id=? AND quote_id IS NOT NULL AND payment_type IN ('client_advance','client_balance')").bind(orderId,a.id).first();if(!record)return bad("Payment order does not belong to this client.",404);
  const expected=await hmacHex(env.RAZORPAY_KEY_SECRET,orderId+"|"+paymentId);if(!constantTime(expected,signature))return bad("Razorpay payment signature did not match.",400,"signature_invalid");
  const pr=await fetch("https://api.razorpay.com/v1/payments/"+encodeURIComponent(paymentId),{headers:{Authorization:"Basic "+btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET)}}),payment=await pr.json().catch(()=>({}));
  if(!pr.ok||payment.order_id!==orderId||payment.amount!==record.amount_minor||String(payment.currency||"").toUpperCase()!==record.currency||payment.status!=="captured")return bad("Razorpay has not confirmed the captured client payment. Quote remains unpaid/partial.",409,"payment_not_captured");if(record.status==="succeeded"&&record.provider_payment_id!==paymentId)return bad("A different captured payment is already recorded for this order.",409,"payment_already_settled");
  if(record.status!=="succeeded"){
   const settled=await env.DB.prepare("UPDATE payments SET provider_payment_id=?,status='succeeded',verified_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed') AND (provider_payment_id IS NULL OR provider_payment_id=?)").bind(paymentId,record.id,paymentId).run();
   if(Number(settled.meta?.changes||0)!==1){
    const latest=await env.DB.prepare("SELECT status,provider_payment_id FROM payments WHERE id=?").bind(record.id).first();
    if(latest?.status!=="succeeded"||latest.provider_payment_id!==paymentId)return bad("Another payment verification changed this order. Reconcile the provider payment before retrying.",409,"payment_verification_conflict");
   }
  }
  const verified=await env.DB.prepare("SELECT status,provider_payment_id,quote_id FROM payments WHERE id=? AND user_id=?").bind(record.id,a.id).first();
  if(!verified||verified.status!=="succeeded"||verified.provider_payment_id!==paymentId||verified.quote_id!==record.quote_id)return bad("Captured payment could not be confirmed in the CSA ledger. Reconciliation is required.",409,"payment_ledger_conflict");
  const paidRow=await env.DB.prepare("SELECT COALESCE(SUM(amount_minor),0) AS paid FROM payments WHERE quote_id=? AND payment_type IN ('client_advance','client_balance') AND status='succeeded'").bind(record.quote_id).first(),quote=await env.DB.prepare("SELECT total_amount_minor FROM client_quotes WHERE id=? AND client_id=?").bind(record.quote_id,a.id).first();
  if(!quote)return bad("Client quotation record not found.",404);
  if(Number(paidRow?.paid||0)>Number(quote.total_amount_minor))return bad("Captured client payments exceed the quotation total. Finance reconciliation is required.",409,"quote_payment_overpayment");
  const paymentStatus=Number(paidRow?.paid||0)>=quote.total_amount_minor?"paid":"partial";
  const quoteUpdated=await env.DB.prepare("UPDATE client_quotes SET payment_status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND client_id=?").bind(paymentStatus,record.quote_id,a.id).run();
  if(Number(quoteUpdated.meta?.changes||0)!==1)return bad("Captured payment is recorded, but the quotation payment summary needs reconciliation.",409,"quote_payment_summary_conflict");
  await log(env,a.id,"client_quote_payment_verified","payment",record.id,{quote_id:record.quote_id,payment_type:record.payment_type,payment_status:paymentStatus});
  return out({ok:true,status:"captured",payment_status:paymentStatus,paid_minor:Number(paidRow?.paid||0),total_minor:quote.total_amount_minor});
 }
 if(m==="POST"&&p==="/v1/projects"){
  const a=await user(req,env,["client"]);const countryBlock=await countryFeatureBlock(env,a.id,"orders");if(countryBlock)return countryBlock;const b=await req.json(),title=txt(b.title,180),cat=txt(b.category,80),brief=txt(b.brief,12000),budget=amt(b.budget_amount_minor),cur=txt(b.budget_currency,3).toUpperCase();
  const rawReq=b.requirements&&typeof b.requirements==="object"&&!Array.isArray(b.requirements)?b.requirements:{};
  const requirements={
   communication_language:txt(rawReq.communication_language,40),
   source_language:txt(rawReq.source_language,40),
   output_language:txt(rawReq.output_language,40),
   subtitle_languages:txt(rawReq.subtitle_languages,200),
   client_country:txt(rawReq.client_country,100),
   client_region:txt(rawReq.client_region,100),
   client_city:txt(rawReq.client_city,100),
   project_mode:txt(rawReq.project_mode,20),
   project_location:txt(rawReq.project_location,300),
   client_timezone:txt(rawReq.client_timezone,80),
   contact_name:txt(rawReq.contact_name,100),
   contact_phone:txt(rawReq.contact_phone,30),
   content_style:txt(rawReq.content_style,100),
   dialect:txt(rawReq.dialect,100),
   service_package:txt(rawReq.service_package,100),
   project_type:txt(rawReq.project_type,120),
   raw_footage_duration:txt(rawReq.raw_footage_duration,80)
  };
  if(!requirements.communication_language||!requirements.source_language||!requirements.output_language||!requirements.client_country||!requirements.client_city||!["remote","onsite","hybrid"].includes(requirements.project_mode))return bad("Communication language, source language, output language, country, city and project mode are required.");

  const recommendBudget=b.budget_type==="recommend";
  if(!title||!cat||!brief||(!budget&&!recommendBudget)||!/^[A-Z]{3}$/.test(cur))return bad("Project title, category, brief, and a valid ISO currency are required. A budget is optional when you select Recommend a budget.");
  const pid=uid("prj"),code="CSA-"+new Date().getUTCFullYear()+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
  await env.DB.prepare("INSERT INTO projects(id,public_project_code,client_id,title,category,brief,raw_footage_minutes,final_duration_minutes,video_count,resolution,aspect_ratio,requirements_json,reference_url,budget_amount_minor,budget_currency,budget_type,preferred_deadline,priority,revisions_included,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'submitted')").bind(pid,code,a.id,title,cat,brief,Number.isInteger(b.raw_footage_minutes)?b.raw_footage_minutes:null,Number.isInteger(b.final_duration_minutes)?b.final_duration_minutes:null,Number.isInteger(b.video_count)?b.video_count:null,txt(b.resolution,20)||null,txt(b.aspect_ratio,20)||null,JSON.stringify(requirements),txt(b.reference_url,1000)||null,budget,cur,["fixed","flexible","recommend"].includes(b.budget_type)?b.budget_type:"fixed",txt(b.preferred_deadline,40)||null,["normal","urgent","flexible"].includes(b.priority)?b.priority:"normal",Number.isInteger(b.revisions_included)?Math.max(0,Math.min(10,b.revisions_included)):2).run();
  await env.DB.prepare("UPDATE client_profiles SET country=?,preferred_language=? WHERE user_id=?").bind(requirements.client_country,requirements.communication_language,a.id).run();
  await log(env,a.id,"project_submitted","project",pid);
  return out({ok:true,project_id:pid,project_code:code,status:"submitted"},201);
 }
 if(m==="GET"&&p==="/v1/editor/agreements"){
  await user(req,env,["editor"]);
  const r=await env.DB.prepare("SELECT id,version,title,body_markdown FROM agreement_versions WHERE agreement_type='project_specific' AND active=1 ORDER BY created_at DESC").all();
  return out({ok:true,agreements:r.results||[]});
 }
 if(m==="GET"&&p==="/v1/editor/offers"){
  const a=await user(req,env,["editor"]),r=await env.DB.prepare("SELECT o.id,o.offer_message,o.proposed_fee_minor,o.fee_currency,o.delivery_days,o.deposit_amount_minor,o.deposit_currency,o.offer_expires_at,o.status,p.public_project_code,p.title,p.category,p.brief,p.requirements_json,p.preferred_deadline,p.revisions_included FROM project_offers o JOIN projects p ON p.id=o.project_id WHERE o.editor_id=? AND o.status IN ('offered','accepted_pending_terms','terms_accepted_pending_deposit','deposit_pending','ready_for_assignment','assigned') ORDER BY o.created_at DESC").bind(a.id).all();
  return out({ok:true,offers:r.results||[]});
 }
 const ac=p.match(/^\/v1\/offers\/([\w-]+)\/accept$/);
 if(m==="POST"&&ac){
  const a=await user(req,env,["editor"]),r=await env.DB.prepare("UPDATE project_offers SET status='accepted_pending_terms',accepted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND editor_id=? AND status='offered' AND (offer_expires_at IS NULL OR offer_expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now'))").bind(ac[1],a.id).run();
  if(!r.meta?.changes)return bad("Offer is expired, unavailable or already processed.",409,"offer_not_available");
  await log(env,a.id,"offer_accepted","offer",ac[1]);return out({ok:true,next_step:"review_project_terms"});
 }
 const tm=p.match(/^\/v1\/offers\/([\w-]+)\/terms$/);
 if(m==="POST"&&tm){
  const a=await user(req,env,["editor"]),b=await req.json();if(b.accept!==true||!txt(b.agreement_version_id,100))return bad("Explicit agreement acceptance and version are required.");
  const o=await env.DB.prepare("SELECT id,project_id,status FROM project_offers WHERE id=? AND editor_id=?").bind(tm[1],a.id).first();
  if(!o||o.status!=="accepted_pending_terms")return bad("Offer is not awaiting agreement.",409);
  const ag=await env.DB.prepare("SELECT id FROM agreement_versions WHERE id=? AND agreement_type='project_specific' AND active=1").bind(b.agreement_version_id).first();if(!ag)return bad("Agreement version is not active.",409);
  await env.DB.prepare("INSERT INTO agreement_acceptances(id,agreement_version_id,user_id,project_id,offer_id) VALUES(?,?,?,?,?)").bind(uid("agr"),ag.id,a.id,o.project_id,tm[1]).run();
  await env.DB.prepare("UPDATE project_offers SET status='terms_accepted_pending_deposit' WHERE id=? AND editor_id=?").bind(tm[1],a.id).run();
  await log(env,a.id,"project_terms_accepted","offer",tm[1],{agreement_version_id:ag.id});return out({ok:true,next_step:"security_deposit_payment"});
 }
 const pay=p.match(/^\/v1\/offers\/([\w-]+)\/deposit\/checkout$/);
 if(m==="POST"&&p.startsWith("/v1/admin/offers/")&&p.endsWith("/assign")){
  const a=await user(req,env,["admin"]),offerId=p.split("/")[4],o=await env.DB.prepare("SELECT id,project_id,editor_id,delivery_days,status FROM project_offers WHERE id=?").bind(offerId).first();
  if(!o||o.status!=="ready_for_assignment")return bad("Offer is not paid and ready for assignment.",409);const countryBlock=await projectCountryFeatureBlock(env,o.project_id,"orders",o.editor_id);if(countryBlock)return countryBlock;
  const due=new Date(Date.now()+o.delivery_days*86400000).toISOString(),assignmentId=uid("asn");
  await env.DB.batch([
   env.DB.prepare("INSERT INTO assignments(id,project_id,offer_id,editor_id,assigned_by,due_at,status) VALUES(?,?,?,?,?,?,'active')").bind(assignmentId,o.project_id,o.id,o.editor_id,a.id,due),
   env.DB.prepare("UPDATE project_offers SET status='assigned' WHERE id=? AND status='ready_for_assignment'").bind(o.id),
   env.DB.prepare("UPDATE projects SET status='assigned',client_visible_status='in_progress',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(o.project_id)
  ]);
  await log(env,a.id,"project_assignment_confirmed","assignment",assignmentId,{project_id:o.project_id,offer_id:o.id});
  let legacyBridgeStatus="not_linked";
  const orderClaim=await env.DB.prepare("SELECT legacy_order_id,legacy_order_code FROM legacy_video_order_claims WHERE project_id=?").bind(o.project_id).first();
  const editorLink=await env.DB.prepare("SELECT legacy_editor_id FROM legacy_editor_identity_links WHERE editor_user_id=? AND link_status='active'").bind(o.editor_id).first();
  if(orderClaim&&editorLink){
   const key="csa-assignment-"+assignmentId;
   try{
    await env.DB.prepare("INSERT OR IGNORE INTO legacy_assignment_links(global_assignment_id,legacy_order_id,idempotency_key,bridge_status) VALUES(?,?,?,'pending')").bind(assignmentId,orderClaim.legacy_order_id,key).run();
    const link=await env.DB.prepare("SELECT legacy_order_id,legacy_assignment_id,idempotency_key,bridge_status FROM legacy_assignment_links WHERE global_assignment_id=?").bind(assignmentId).first();
    if(!link||link.legacy_order_id!==orderClaim.legacy_order_id||link.idempotency_key!==key){legacyBridgeStatus="conflict";}
    else if(link.bridge_status==="created"&&link.legacy_assignment_id){legacyBridgeStatus="created";}
    else if(link.bridge_status!=="revoked"){
     const legacy=await callLegacyAssignmentBridge(env,{purpose:"assignment-sync",global_assignment_id:assignmentId,legacy_order_id:orderClaim.legacy_order_id,legacy_order_code:orderClaim.legacy_order_code,legacy_editor_id:editorLink.legacy_editor_id,idempotency_key:key});
     await env.DB.prepare("UPDATE legacy_assignment_links SET legacy_assignment_id=?,bridge_status='created',last_error_code=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE global_assignment_id=?").bind(legacy.legacy_assignment_id,assignmentId).run();
     legacyBridgeStatus="created";
    }else legacyBridgeStatus="revoked";
   }catch(error){
    const errorCode=String(error?.message||"legacy_bridge_failed").replace(/[^A-Za-z0-9_.:-]/g,"_").slice(0,80);
    await env.DB.prepare("UPDATE legacy_assignment_links SET bridge_status='failed',last_error_code=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE global_assignment_id=? AND bridge_status IN ('pending','failed')").bind(errorCode,assignmentId).run().catch(()=>{});
    await log(env,a.id,"legacy_assignment_bridge_failed","assignment",assignmentId,{error_code:errorCode});
    legacyBridgeStatus="failed";
   }
  }
  await log(env,a.id,"project_assignment_bridge_status","assignment",assignmentId,{legacy_bridge_status:legacyBridgeStatus});
  return out({ok:true,assignment_id:assignmentId,status:"assigned",due_at:due,legacy_bridge_status:legacyBridgeStatus},201);
 }
 const legacySyncPrefix="/v1/admin/assignments/",legacySyncSuffix="/legacy-sync";
 const legacySyncAssignmentId=p.startsWith(legacySyncPrefix)&&p.endsWith(legacySyncSuffix)?p.slice(legacySyncPrefix.length,-legacySyncSuffix.length):"";
 if(m==="POST"&&legacySyncAssignmentId){
  const a=await user(req,env,["admin"]),assignmentId=legacySyncAssignmentId;
  if(!/^[A-Za-z0-9_-]{8,100}$/.test(assignmentId))return bad("Invalid assignment ID.");
  const assignment=await env.DB.prepare("SELECT id,project_id,editor_id FROM assignments WHERE id=?").bind(assignmentId).first();
  if(!assignment)return bad("Assignment not found.",404);
  const orderClaim=await env.DB.prepare("SELECT legacy_order_id,legacy_order_code FROM legacy_video_order_claims WHERE project_id=?").bind(assignment.project_id).first();
  const editorLink=await env.DB.prepare("SELECT legacy_editor_id FROM legacy_editor_identity_links WHERE editor_user_id=? AND link_status='active'").bind(assignment.editor_id).first();
  if(!orderClaim||!editorLink)return bad("Legacy order and active editor identity mappings are required before synchronization.",409,"legacy_mapping_missing");
  const key="csa-assignment-"+assignmentId;
  try{
   await env.DB.prepare("INSERT OR IGNORE INTO legacy_assignment_links(global_assignment_id,legacy_order_id,idempotency_key,bridge_status) VALUES(?,?,?,'pending')").bind(assignmentId,orderClaim.legacy_order_id,key).run();
   const link=await env.DB.prepare("SELECT legacy_order_id,legacy_assignment_id,idempotency_key,bridge_status FROM legacy_assignment_links WHERE global_assignment_id=?").bind(assignmentId).first();
   if(!link||link.legacy_order_id!==orderClaim.legacy_order_id||link.idempotency_key!==key)return bad("Legacy order is already linked to another Global assignment.",409,"legacy_assignment_link_conflict");
   if(link.bridge_status==="created"&&link.legacy_assignment_id)return out({ok:true,assignment_id:assignmentId,legacy_assignment_id:link.legacy_assignment_id,legacy_bridge_status:"created",idempotent:true});
   if(link.bridge_status==="revoked")return bad("This legacy assignment link was revoked and cannot be retried.",409,"legacy_assignment_link_revoked");
   const legacy=await callLegacyAssignmentBridge(env,{purpose:"assignment-sync",global_assignment_id:assignmentId,legacy_order_id:orderClaim.legacy_order_id,legacy_order_code:orderClaim.legacy_order_code,legacy_editor_id:editorLink.legacy_editor_id,idempotency_key:key});
   await env.DB.prepare("UPDATE legacy_assignment_links SET legacy_assignment_id=?,bridge_status='created',last_error_code=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE global_assignment_id=?").bind(legacy.legacy_assignment_id,assignmentId).run();
   await log(env,a.id,"legacy_assignment_bridge_created","assignment",assignmentId,{legacy_assignment_id:legacy.legacy_assignment_id});
   return out({ok:true,assignment_id:assignmentId,legacy_assignment_id:legacy.legacy_assignment_id,legacy_bridge_status:"created",idempotent:!!legacy.idempotent});
  }catch(error){
   const errorCode=String(error?.message||"legacy_bridge_failed").replace(/[^A-Za-z0-9_.:-]/g,"_").slice(0,80);
   await env.DB.prepare("UPDATE legacy_assignment_links SET bridge_status='failed',last_error_code=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE global_assignment_id=? AND bridge_status IN ('pending','failed')").bind(errorCode,assignmentId).run().catch(()=>{});
   await log(env,a.id,"legacy_assignment_bridge_failed","assignment",assignmentId,{error_code:errorCode});
   return bad("Legacy assignment synchronization failed; the Global assignment remains active and can be retried.",503,"legacy_bridge_failed");
  }
 }
 if(m==="POST"&&p.startsWith("/v1/offers/")&&p.endsWith("/deposit/checkout")){
  const offerId=p.split("/")[3],a=await user(req,env,["editor"]);
  if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||(env.ENVIRONMENT==="staging"&&!String(env.RAZORPAY_KEY_ID).startsWith("rzp_test_")))return bad("Razorpay Test Mode credentials are required on the staging Worker.",503,"test_mode_required");
  const offer=await env.DB.prepare("SELECT o.id,o.project_id,o.status,o.deposit_amount_minor,o.deposit_currency,p.title FROM project_offers o JOIN projects p ON p.id=o.project_id WHERE o.id=? AND o.editor_id=?").bind(offerId,a.id).first();
  if(!offer||!["terms_accepted_pending_deposit","deposit_pending"].includes(offer.status))return bad("Accept the offer and project agreement before paying the deposit.",409);const projectCountryBlock=await projectCountryFeatureBlock(env,offer.project_id,"orders");if(projectCountryBlock)return projectCountryBlock;const editorCountryBlock=await countryFeatureBlock(env,a.id,"payments");if(editorCountryBlock)return editorCountryBlock;
  if(!Number.isSafeInteger(offer.deposit_amount_minor)||offer.deposit_amount_minor<=0)return bad("Invalid deposit amount.",409);
  
  const legacyPrior=await env.DB.prepare("SELECT id,provider_order_id,amount_minor,currency,status FROM payments WHERE offer_id=? AND payment_type='editor_security_deposit' AND status IN ('created','pending') ORDER BY created_at DESC LIMIT 1").bind(offer.id).first();
  if(legacyPrior){if(legacyPrior.provider_order_id)return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:legacyPrior.provider_order_id,amount:legacyPrior.amount_minor,currency:legacyPrior.currency,payment_id:legacyPrior.id,checkout_name:"CSA Global",description:"Project-specific editor security deposit"});return bad("An earlier Editor deposit order is awaiting reconciliation. Do not create another order.",409,"payment_order_reconciliation_required");}
  const idem="editor-deposit:"+offer.id;
  const prior=await env.DB.prepare("SELECT id,provider_order_id,amount_minor,currency,status FROM payments WHERE idempotency_key=?").bind(idem).first();
  if(prior){if(prior.provider_order_id&&["created","pending"].includes(prior.status))return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:prior.provider_order_id,amount:prior.amount_minor,currency:prior.currency,payment_id:prior.id,checkout_name:"CSA Global",description:"Project-specific editor security deposit"});return bad("A previous Editor deposit attempt is pending or failed and requires provider reconciliation before retry.",409,"payment_order_reconciliation_required");}
  const paymentId=uid("pay");
  try{await env.DB.prepare("INSERT INTO payments(id,user_id,project_id,offer_id,payment_type,amount_minor,currency,provider,provider_order_id,idempotency_key,status) VALUES(?,?,?,?, 'editor_security_deposit',?,?, 'razorpay',NULL,?,'created')").bind(paymentId,a.id,offer.project_id,offer.id,offer.deposit_amount_minor,offer.deposit_currency,idem).run();}
  catch(e){
   if(!String(e.message||"").includes("UNIQUE"))throw e;
   const raced=await env.DB.prepare("SELECT id,provider_order_id,amount_minor,currency,status FROM payments WHERE idempotency_key=?").bind(idem).first();
   if(raced&&raced.provider_order_id&&["created","pending"].includes(raced.status)&&Number(raced.amount_minor)===Number(offer.deposit_amount_minor)&&String(raced.currency).toUpperCase()===String(offer.deposit_currency).toUpperCase())return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:raced.provider_order_id,amount:raced.amount_minor,currency:raced.currency,payment_id:raced.id,checkout_name:"CSA Global",description:"Project-specific editor security deposit"});
   return bad("A concurrent Editor deposit checkout already reserved this offer. Reconcile its provider order before retrying.",409,"payment_order_reservation_conflict");
  }
  let orderRes;try{orderRes=await fetch("https://api.razorpay.com/v1/orders",{method:"POST",headers:{Authorization:"Basic "+btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET),"content-type":"application/json"},body:JSON.stringify({amount:offer.deposit_amount_minor,currency:offer.deposit_currency,receipt:paymentId.slice(0,40),notes:{offer_id:offer.id,project_id:offer.project_id,payment_type:"editor_security_deposit"}})});}catch{await log(env,a.id,"razorpay_deposit_order_unknown","payment",paymentId,{offer_id:offer.id});return bad("Razorpay order response is uncertain. The Editor deposit reservation is locked for reconciliation; do not retry.",503,"payment_order_creation_unknown");}
  const order=await orderRes.json().catch(()=>({}));
  if(!orderRes.ok||!order.id||order.amount!==offer.deposit_amount_minor||String(order.currency).toUpperCase()!==String(offer.deposit_currency).toUpperCase()){await env.DB.prepare("UPDATE payments SET status='failed',provider_order_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='created'").bind(order.id||null,paymentId).run();return bad("Razorpay order creation failed or amount/currency mismatch. Reconcile the failed attempt before retrying.",502,"razorpay_order_failed");}
  const linked=await env.DB.prepare("UPDATE payments SET provider_order_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='created' AND provider_order_id IS NULL").bind(order.id,paymentId).run();
  if(!linked.meta?.changes)return bad("Editor deposit order reservation changed unexpectedly. Reconcile before retrying.",409,"payment_order_reservation_conflict");
  await env.DB.prepare("UPDATE project_offers SET status='deposit_pending' WHERE id=?").bind(offer.id).run();
  await log(env,a.id,"razorpay_deposit_order_created","payment",paymentId,{offer_id:offer.id});
  return out({ok:true,key_id:env.RAZORPAY_KEY_ID,order_id:order.id,amount:order.amount,currency:order.currency,payment_id:paymentId,checkout_name:"CSA Global",description:"Project-specific editor security deposit"},201);

 }
 if(m==="POST"&&p==="/v1/payments/razorpay/verify"){
  const a=await user(req,env,["editor"]),b=await req.json(),orderId=txt(b.razorpay_order_id,100),paymentId=txt(b.razorpay_payment_id,100),signature=txt(b.razorpay_signature,200);
  if(!orderId||!paymentId||!signature||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_KEY_ID||(env.ENVIRONMENT==="staging"&&!String(env.RAZORPAY_KEY_ID).startsWith("rzp_test_")))return bad("Payment verification requires Razorpay Test Mode credentials on staging.",503,"test_mode_required");
  const record=await env.DB.prepare("SELECT * FROM payments WHERE provider_order_id=? AND user_id=? AND payment_type='editor_security_deposit'").bind(orderId,a.id).first();
  if(!record)return bad("Payment order does not belong to this editor.",404);
  const expected=await hmacHex(env.RAZORPAY_KEY_SECRET,orderId+"|"+paymentId);
  if(!constantTime(expected,signature))return bad("Razorpay payment signature did not match.",400,"signature_invalid");
  const pr=await fetch("https://api.razorpay.com/v1/payments/"+encodeURIComponent(paymentId),{headers:{Authorization:"Basic "+btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET)}});
  const payment=await pr.json();
  if(!pr.ok||payment.order_id!==orderId||payment.amount!==record.amount_minor||payment.currency!==record.currency||payment.status!=="captured")return bad("Razorpay has not confirmed a captured payment. Assignment remains locked.",409,"payment_not_captured");if(record.status==="succeeded"&&record.provider_payment_id!==paymentId)return bad("A different captured payment is already recorded for this order.",409,"payment_already_settled");
  if(record.status!=="succeeded"){
   const settled=await env.DB.batch([
    env.DB.prepare("UPDATE payments SET provider_payment_id=?,status='succeeded',verified_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed') AND (provider_payment_id IS NULL OR provider_payment_id=?)").bind(paymentId,record.id,paymentId),
    env.DB.prepare("INSERT OR IGNORE INTO deposit_ledger(id,editor_id,project_id,offer_id,payment_id,entry_type,amount_minor,currency,notes,created_by) VALUES(?,?,?,?,?,'deposit_received',?,?,?,?)").bind(uid("dep"),a.id,record.project_id,record.offer_id,record.id,record.amount_minor,record.currency,"Razorpay captured payment",a.id),
    env.DB.prepare("INSERT OR IGNORE INTO deposit_ledger(id,editor_id,project_id,offer_id,payment_id,entry_type,amount_minor,currency,notes,created_by) VALUES(?,?,?,?,?,'deposit_locked',?,?,?,?)").bind(uid("dep"),a.id,record.project_id,record.offer_id,record.id,record.amount_minor,record.currency,"Locked to project pending CSA release/refund decision",a.id),
    env.DB.prepare("UPDATE project_offers SET status='ready_for_assignment' WHERE id=? AND status='deposit_pending'").bind(record.offer_id)
   ]);
   if(Number(settled?.[0]?.meta?.changes||0)!==1||Number(settled?.[1]?.meta?.changes||0)!==1||Number(settled?.[2]?.meta?.changes||0)!==1||Number(settled?.[3]?.meta?.changes||0)!==1){
    const latest=await env.DB.prepare("SELECT status,provider_payment_id FROM payments WHERE id=?").bind(record.id).first();
    if(latest?.status!=="succeeded"||latest.provider_payment_id!==paymentId)return bad("Another deposit verification changed this order. Reconcile the provider payment before retrying.",409,"deposit_verification_conflict");
    return bad("Deposit was captured but its ledger or offer transition needs Finance reconciliation.",409,"deposit_ledger_conflict");
   }
   const verified=await env.DB.prepare("SELECT status,provider_payment_id FROM payments WHERE id=? AND user_id=?").bind(record.id,a.id).first();
   const offerState=await env.DB.prepare("SELECT status FROM project_offers WHERE id=? AND editor_id=?").bind(record.offer_id,a.id).first();
   if(verified?.status!=="succeeded"||verified.provider_payment_id!==paymentId||offerState?.status!=="ready_for_assignment")return bad("Captured deposit could not be confirmed across the payment and offer records. Finance reconciliation is required.",409,"deposit_state_conflict");
   await log(env,a.id,"razorpay_deposit_verified","payment",record.id,{provider_payment_id:paymentId});
  }
  const ledgerRows=await env.DB.prepare("SELECT entry_type,editor_id,project_id,offer_id,amount_minor,currency FROM deposit_ledger WHERE payment_id=? AND entry_type IN ('deposit_received','deposit_locked')").bind(record.id).all();
  const exactLedger=(kind)=>ledgerRows?.results?.filter(row=>row.entry_type===kind&&row.editor_id===a.id&&row.project_id===record.project_id&&row.offer_id===record.offer_id&&Number(row.amount_minor)===Number(record.amount_minor)&&String(row.currency||"").toUpperCase()===String(record.currency||"").toUpperCase()).length===1;
  const finalOffer=await env.DB.prepare("SELECT status FROM project_offers WHERE id=? AND editor_id=? AND project_id=?").bind(record.offer_id,a.id,record.project_id).first();
  if(ledgerRows?.results?.length!==2||!exactLedger("deposit_received")||!exactLedger("deposit_locked")||!["ready_for_assignment","assigned","accepted"].includes(finalOffer?.status))return bad("Captured deposit verification does not match its exact ledger and offer state. Finance reconciliation is required.",409,"deposit_ledger_readback_conflict");
  return out({ok:true,status:"captured",next_step:"await_csa_assignment"});
 }
 if(m==="POST"&&p==="/v1/webhooks/razorpay"){
  if(!env.RAZORPAY_WEBHOOK_SECRET||(env.ENVIRONMENT==="staging"&&!String(env.RAZORPAY_KEY_ID||"").startsWith("rzp_test_")))return bad("Razorpay Test Mode webhook credentials are not configured.",503,"test_mode_required");
  const raw=await req.text(),sig=req.headers.get("x-razorpay-signature")||"",eventId=req.headers.get("x-razorpay-event-id")||"";
  if(!sig||!eventId||!constantTime(await hmacHex(env.RAZORPAY_WEBHOOK_SECRET,raw),sig))return bad("Webhook signature verification failed.",401,"webhook_signature_invalid");
  const body=JSON.parse(raw),event=txt(body.event,100);
  const refundEntity=body.payload?.refund?.entity;
  if(event.startsWith("refund.")&&refundEntity?.payment_id){
   const clientPayment=await env.DB.prepare("SELECT * FROM payments WHERE provider='razorpay' AND provider_payment_id=? AND payment_type IN ('client_advance','client_balance')").bind(refundEntity.payment_id).first();
   if(clientPayment){
    const eventPayload=JSON.stringify({event,refund_id:refundEntity.id,payment_id:refundEntity.payment_id,amount:refundEntity.amount??null,currency:refundEntity.currency??null,request_id:refundEntity.notes?.csa_refund_request_id??null});
    try{await env.DB.prepare("INSERT INTO payment_webhook_events(id,provider,event_id,event_type,payment_id,payload_json) VALUES(?, 'razorpay',?,?,?,?)").bind(uid("evt"),eventId,event,clientPayment.id,eventPayload).run();}
    catch(e){
     if(!String(e.message||"").includes("UNIQUE"))throw e;
     const priorEvent=await env.DB.prepare("SELECT event_type,payment_id,payload_json FROM payment_webhook_events WHERE event_id=? AND provider='razorpay'").bind(eventId).first();
     if(!priorEvent||priorEvent.event_type!==event||priorEvent.payment_id!==clientPayment.id||priorEvent.payload_json!==eventPayload)return bad("Webhook event ID conflicts with a different persisted refund payload.",409,"webhook_event_conflict");
     // Exact duplicate payloads are safely reprocessed; downstream refund writes are idempotent and read back.
    }
    const requestId=txt(refundEntity.notes?.csa_refund_request_id,120);
    const refundRows=requestId?await env.DB.prepare("SELECT * FROM client_refund_requests WHERE id=? AND payment_id=?").bind(requestId,clientPayment.id).all():await env.DB.prepare("SELECT * FROM client_refund_requests WHERE payment_id=? AND provider_refund_id=?").bind(clientPayment.id,refundEntity.id).all();
    const refund=refundRows?.results?.length===1?refundRows.results[0]:null;
    if(!refund)return out({ok:true,ignored:true,reason:"No uniquely matching CSA client refund request was found; Finance reconciliation is required."});
    const amountMatches=Number(refundEntity.amount)===Number(refund.amount_minor);
    const currencyMatches=String(refundEntity.currency||"").toUpperCase()===String(refund.currency||"").toUpperCase();
    const sourceMatches=refund.client_id===clientPayment.user_id&&refund.project_id===clientPayment.project_id;
    const refundIdMatches=!refund.provider_refund_id||refund.provider_refund_id===refundEntity.id;
    if(!amountMatches||!currencyMatches||!sourceMatches||!refundIdMatches){
     const detail={event,refund_id:refundEntity.id,received_amount:refundEntity.amount??null,received_currency:refundEntity.currency??null,expected_amount:refund.amount_minor,expected_currency:refund.currency,refund_id_conflict:!refundIdMatches,source_conflict:!sourceMatches};
     await env.DB.prepare("UPDATE client_refund_requests SET status='unknown',provider_response_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status NOT IN ('processed','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?)").bind(JSON.stringify(detail).slice(0,3000),refund.id,refundEntity.id).run();
     const mismatchRefund=await env.DB.prepare("SELECT status FROM client_refund_requests WHERE id=? AND payment_id=?").bind(refund.id,clientPayment.id).first();
     await log(env,clientPayment.user_id,"client_refund_webhook_mismatch","client_refund",refund.id,{...detail,persisted_status:mismatchRefund?.status||null});
     return out({ok:true,processed:false,refund_status:mismatchRefund?.status||refund.status,reason:"Refund amount, currency or provider reference mismatch requires Finance reconciliation."});
    }
    const incoming=event==="refund.processed"?"processed":event==="refund.failed"?"failed":"processing";
    const responseJson=JSON.stringify({event,refund_id:refundEntity.id,amount:refundEntity.amount,currency:refundEntity.currency}).slice(0,3000);
    await env.DB.prepare("UPDATE client_refund_requests SET provider_refund_id=COALESCE(provider_refund_id,?),status=CASE WHEN status IN ('processed','failed') THEN status ELSE ? END,provider_response_json=?,processed_at=CASE WHEN ?='processed' THEN COALESCE(processed_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ELSE processed_at END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND (provider_refund_id IS NULL OR provider_refund_id=?) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=? AND other.id<>client_refund_requests.id) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=?)").bind(refundEntity.id,incoming,incoming,responseJson,incoming,refund.id,refundEntity.id,refundEntity.id,refundEntity.id).run();
    const persistedRefund=await env.DB.prepare("SELECT provider_refund_id,status,amount_minor,currency FROM client_refund_requests WHERE id=? AND payment_id=?").bind(refund.id,clientPayment.id).first();
    if(!persistedRefund||persistedRefund.provider_refund_id!==refundEntity.id||Number(persistedRefund.amount_minor)!==Number(refund.amount_minor)||String(persistedRefund.currency).toUpperCase()!==String(refund.currency).toUpperCase()){
     await log(env,clientPayment.user_id,"client_refund_webhook_conflict","client_refund",refund.id,{provider_refund_id:refundEntity.id});
     return bad("Client refund webhook could not be reconciled to its request. Finance review is required.",409,"client_refund_webhook_conflict");
    }
    const finalStatus=persistedRefund.status;
    if(finalStatus==="processed"){
     const paymentUpdate=await env.DB.prepare("UPDATE payments SET status=CASE WHEN (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')>=amount_minor THEN 'refunded' ELSE 'partially_refunded' END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('succeeded','partially_refunded','refunded') AND (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')<=amount_minor").bind(clientPayment.id,clientPayment.id,clientPayment.id).run();
     const savedPayment=await env.DB.prepare("SELECT status,amount_minor,(SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=payments.id AND status='processed') AS processed_total_minor FROM payments WHERE id=?").bind(clientPayment.id).first();
     const processedTotal=Number(savedPayment?.processed_total_minor||0);
     if(processedTotal>Number(savedPayment?.amount_minor||clientPayment.amount_minor)){
      await log(env,clientPayment.user_id,"client_refund_over_refund_webhook","client_refund",refund.id,{payment_id:clientPayment.id,provider_refund_id:refundEntity.id,processed_refund_total_minor:processedTotal,payment_amount_minor:savedPayment?.amount_minor??clientPayment.amount_minor});
      return bad("Provider refund events exceed the original payment amount. Finance reconciliation is required.",409,"client_refund_over_refunded");
     }
     if(!paymentUpdate?.meta?.changes||!savedPayment||!["partially_refunded","refunded"].includes(savedPayment.status)){
      await log(env,clientPayment.user_id,"client_refund_payment_conflict","client_refund",refund.id,{persisted_status:savedPayment?.status||null,processed_refund_total_minor:processedTotal});
      return bad("Client refund was processed but payment totals need Finance reconciliation.",409,"client_refund_payment_conflict");
     }
    }
    await log(env,clientPayment.user_id,"client_refund_webhook_"+finalStatus,"client_refund",refund.id,{payment_id:clientPayment.id,provider_refund_id:refundEntity.id,amount_minor:refund.amount_minor,currency:refund.currency});
    return out({ok:true,processed:true,refund_status:finalStatus,refund_id:refund.id});
   }
  }
  if(event.startsWith("refund.")&&refundEntity?.payment_id){
   const payment=await env.DB.prepare("SELECT * FROM payments WHERE provider='razorpay' AND provider_payment_id=? AND payment_type='editor_security_deposit'").bind(refundEntity.payment_id).first();
   if(!payment)return out({ok:true,ignored:true});
   const refundRows=await env.DB.prepare("SELECT id,provider_refund_id,status,amount_minor,currency,editor_id,project_id FROM editor_deposit_refunds WHERE payment_id=?").bind(payment.id).all();
   const refund=refundRows?.results?.length===1?refundRows.results[0]:null;
   const eventPayload=JSON.stringify({event,refund_id:refundEntity.id,payment_id:refundEntity.payment_id,amount:refundEntity.amount??null,currency:refundEntity.currency??null});
   try{await env.DB.prepare("INSERT INTO payment_webhook_events(id,provider,event_id,event_type,payment_id,payload_json) VALUES(?, 'razorpay',?,?,?,?)").bind(uid("evt"),eventId,event,payment.id,eventPayload).run();}
   catch(e){
    if(!String(e.message||"").includes("UNIQUE"))throw e;
    const priorEvent=await env.DB.prepare("SELECT event_type,payment_id,payload_json FROM payment_webhook_events WHERE event_id=? AND provider='razorpay'").bind(eventId).first();
    if(!priorEvent||priorEvent.event_type!==event||priorEvent.payment_id!==payment.id||priorEvent.payload_json!==eventPayload)return bad("Webhook event ID conflicts with a different persisted refund payload.",409,"webhook_event_conflict");
    // Exact duplicate payloads are safely reprocessed; downstream refund writes are idempotent and read back.
   }
   if(!refund)return out({ok:true,ignored:true,reason:"No CSA refund request exists for this payment."});
   const amountMatches=Number(refundEntity.amount)===Number(refund.amount_minor)&&Number(refund.amount_minor)===Number(payment.amount_minor);
   const currencyMatches=String(refundEntity.currency||"").toUpperCase()===String(refund.currency||"").toUpperCase()&&String(refund.currency||"").toUpperCase()===String(payment.currency||"").toUpperCase();
   const sourceMatches=refund.editor_id===payment.user_id&&refund.project_id===payment.project_id;
   const refundIdMatches=!refund.provider_refund_id||refund.provider_refund_id===refundEntity.id;
   if(!amountMatches||!currencyMatches||!sourceMatches||!refundIdMatches){
    const detail={event,refund_id:refundEntity.id,received_amount:refundEntity.amount??null,received_currency:refundEntity.currency??null,expected_amount:refund.amount_minor,expected_currency:refund.currency,refund_id_conflict:!refundIdMatches,source_conflict:!sourceMatches};
    await env.DB.prepare("UPDATE editor_deposit_refunds SET status='unknown',provider_response=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND payment_id=? AND status NOT IN ('processed','failed') AND (provider_refund_id IS NULL OR provider_refund_id=?)").bind(JSON.stringify(detail).slice(0,3000),refund.id,payment.id,refundEntity.id).run();
    const mismatchRefund=await env.DB.prepare("SELECT status FROM editor_deposit_refunds WHERE id=? AND payment_id=?").bind(refund.id,payment.id).first();
    await log(env,payment.user_id,"editor_deposit_refund_unknown","deposit_refund",payment.id,{...detail,persisted_status:mismatchRefund?.status||null});
    return out({ok:true,processed:false,refund_status:mismatchRefund?.status||refund.status,reason:"Refund amount, currency or provider reference did not match the full CSA deposit."});
   }
   const status=event==="refund.processed"?"processed":event==="refund.failed"?"failed":"pending";
   const refundResponse=JSON.stringify({event,refund_id:refundEntity.id,amount:refundEntity.amount,currency:refundEntity.currency}).slice(0,3000);
   // A late created/failed notification must never roll back a refund already confirmed as processed.
   // A failed provider refund is also terminal unless Finance creates a new, separately reconciled request.
   await env.DB.prepare("UPDATE editor_deposit_refunds SET provider_refund_id=COALESCE(provider_refund_id,?),status=CASE WHEN status IN ('processed','failed') THEN status ELSE ? END,provider_response=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND payment_id=? AND (provider_refund_id IS NULL OR provider_refund_id=?) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=? AND other.id<>editor_deposit_refunds.id) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=?)").bind(refundEntity.id,status,status,refundResponse,refund.id,payment.id,refundEntity.id,refundEntity.id,refundEntity.id).run();
   const persistedRefund=await env.DB.prepare("SELECT provider_refund_id,status,amount_minor,currency,editor_id,project_id FROM editor_deposit_refunds WHERE id=? AND payment_id=?").bind(refund.id,payment.id).first();
   if(!persistedRefund||persistedRefund.provider_refund_id!==refundEntity.id||Number(persistedRefund.amount_minor)!==Number(payment.amount_minor)||String(persistedRefund.currency||"").toUpperCase()!==String(payment.currency||"").toUpperCase()||persistedRefund.editor_id!==payment.user_id||persistedRefund.project_id!==payment.project_id){
    const detail={event,received_refund_id:refundEntity.id,persisted_refund_id:persistedRefund?.provider_refund_id||null,reason:"Refund identity changed during webhook reconciliation."};
    await log(env,payment.user_id,"editor_deposit_refund_conflict","deposit_refund",payment.id,detail);
    return out({ok:true,processed:false,refund_status:"unknown",reason:"Refund identity conflict requires Finance reconciliation."});
   }
   const finalStatus=persistedRefund.status;
   if(finalStatus==="processed"){
    await env.DB.prepare("INSERT INTO deposit_ledger(id,editor_id,project_id,offer_id,payment_id,entry_type,amount_minor,currency,notes,created_by) SELECT ?,?,?,?,?, 'deposit_refunded', ?, ?, ?, ? WHERE NOT EXISTS(SELECT 1 FROM deposit_ledger WHERE payment_id=? AND entry_type IN ('deposit_released','deposit_refunded'))").bind(uid("dep"),payment.user_id,payment.project_id,payment.offer_id,payment.id,payment.amount_minor,payment.currency,"Full Razorpay refund processed: "+refundEntity.id,payment.user_id,payment.id).run();
    const ledgerRows=await env.DB.prepare("SELECT id,amount_minor,currency,editor_id,project_id,offer_id,COUNT(*) OVER() AS records,(SELECT COUNT(*) FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_released') AS release_records FROM deposit_ledger WHERE payment_id=? AND entry_type='deposit_refunded'").bind(payment.id,payment.id).all();
    const ledger=ledgerRows?.results?.length===1?ledgerRows.results[0]:null;
    if(!ledger||Number(ledger.records)!==1||Number(ledger.release_records)!==0||Number(ledger.amount_minor)!==Number(payment.amount_minor)||String(ledger.currency).toUpperCase()!==String(payment.currency).toUpperCase()||ledger.editor_id!==payment.user_id||ledger.project_id!==payment.project_id||ledger.offer_id!==payment.offer_id){
     await log(env,payment.user_id,"editor_deposit_refund_ledger_conflict","deposit_refund",payment.id,{provider_refund_id:refundEntity.id});
     return bad("Refund is processed by Razorpay but the deposit refund ledger needs Finance reconciliation.",409,"webhook_refund_ledger_conflict");
    }
    await env.DB.prepare("UPDATE payments SET status='refunded',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('succeeded','refunded')").bind(payment.id).run();
    const persistedPayment=await env.DB.prepare("SELECT status FROM payments WHERE id=?").bind(payment.id).first();
    if(persistedPayment?.status!=="refunded")return bad("Refund is processed but the payment status needs Finance reconciliation.",409,"webhook_refund_payment_conflict");
   }
   await log(env,payment.user_id,"editor_deposit_refund_"+finalStatus,"deposit_refund",payment.id,{provider_refund_id:refundEntity.id,amount_minor:refundEntity.amount,currency:refundEntity.currency});
   return out({ok:true,processed:true,refund_status:finalStatus});
  }
  const entity=body.payload?.payment?.entity||body.payload?.order?.entity,orderId=entity?.order_id||entity?.id;
  if(!orderId)return out({ok:true,ignored:true});
  const record=await env.DB.prepare("SELECT * FROM payments WHERE provider_order_id=? AND provider='razorpay'").bind(orderId).first();
  if(!record)return out({ok:true,ignored:true});
  const eventPayload=JSON.stringify({event,order_id:orderId,provider_payment_id:entity.id||null,amount:entity.amount??null,currency:entity.currency??null,status:entity.status??null});
  try{await env.DB.prepare("INSERT INTO payment_webhook_events(id,provider,event_id,event_type,payment_id,payload_json) VALUES(?, 'razorpay',?,?,?,?)").bind(uid("evt"),eventId,event,record.id,eventPayload).run();}
  catch(e){
   if(!String(e.message||"").includes("UNIQUE"))throw e;
   const priorEvent=await env.DB.prepare("SELECT event_type,payment_id,payload_json FROM payment_webhook_events WHERE event_id=? AND provider='razorpay'").bind(eventId).first();
   if(!priorEvent||priorEvent.event_type!==event||priorEvent.payment_id!==record.id||priorEvent.payload_json!==eventPayload)return bad("Webhook event ID conflicts with a different persisted payment payload.",409,"webhook_event_conflict");
   // Re-run exact duplicate events so an interrupted capture can complete its idempotent ledger checks.
  }
  if(event==="payment.captured"){
   const pid=entity.id||record.provider_payment_id;
   if(!pid||entity.status!=="captured"||entity.amount!==record.amount_minor||String(entity.currency||"").toUpperCase()!==String(record.currency||"").toUpperCase())return bad("Captured webhook amount or currency mismatch.",409);
   if(record.status==="succeeded"&&record.provider_payment_id!==pid)return bad("A different captured payment is already recorded for this order. Finance reconciliation is required.",409,"webhook_payment_conflict");
   if(record.status!=="succeeded"){
    const settled=await env.DB.prepare("UPDATE payments SET provider_payment_id=?,status='succeeded',verified_at=COALESCE(verified_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed') AND (provider_payment_id IS NULL OR provider_payment_id=?)").bind(pid,record.id,pid).run();
    if(Number(settled.meta?.changes||0)!==1){
     const latest=await env.DB.prepare("SELECT status,provider_payment_id FROM payments WHERE id=?").bind(record.id).first();
     if(latest?.status!=="succeeded"||latest.provider_payment_id!==pid)return bad("Webhook payment settlement raced with another payment. Reconcile the provider record.",409,"webhook_payment_conflict");
    }
   }
   const persisted=await env.DB.prepare("SELECT status,provider_payment_id FROM payments WHERE id=?").bind(record.id).first();
   if(persisted?.status!=="succeeded"||persisted.provider_payment_id!==pid)return bad("Captured webhook could not be confirmed in the CSA payment ledger.",409,"webhook_payment_ledger_conflict");
   if(record.payment_type==="editor_security_deposit"){
    const ledger=await env.DB.batch([
     env.DB.prepare("INSERT OR IGNORE INTO deposit_ledger(id,editor_id,project_id,offer_id,payment_id,entry_type,amount_minor,currency,notes,created_by) VALUES(?,?,?,?,?,'deposit_received',?,?,?,?)").bind(uid("dep"),record.user_id,record.project_id,record.offer_id,record.id,record.amount_minor,record.currency,"Razorpay webhook captured payment",record.user_id),
     env.DB.prepare("INSERT OR IGNORE INTO deposit_ledger(id,editor_id,project_id,offer_id,payment_id,entry_type,amount_minor,currency,notes,created_by) VALUES(?,?,?,?,?,'deposit_locked',?,?,?,?)").bind(uid("dep"),record.user_id,record.project_id,record.offer_id,record.id,record.amount_minor,record.currency,"Locked to project pending CSA release/refund decision",record.user_id),
     env.DB.prepare("UPDATE project_offers SET status='ready_for_assignment' WHERE id=? AND status='deposit_pending'").bind(record.offer_id)
    ]);
    const ledgerRows=await env.DB.prepare("SELECT editor_id,project_id,offer_id,entry_type,amount_minor,currency FROM deposit_ledger WHERE payment_id=? AND entry_type IN ('deposit_received','deposit_locked')").bind(record.id).all();
    const entries=ledgerRows?.results||[];
    const exactEntry=(type)=>entries.filter(row=>row.entry_type===type&&row.editor_id===record.user_id&&row.project_id===record.project_id&&row.offer_id===record.offer_id&&Number(row.amount_minor)===Number(record.amount_minor)&&String(row.currency||"").toUpperCase()===String(record.currency||"").toUpperCase()).length===1;
    const offerState=await env.DB.prepare("SELECT status FROM project_offers WHERE id=?").bind(record.offer_id).first();
    if(entries.length!==2||!exactEntry("deposit_received")||!exactEntry("deposit_locked")||!["ready_for_assignment","assigned","accepted"].includes(offerState?.status))return bad("Deposit is captured but its exact ledger entries or offer transition need Finance reconciliation.",409,"webhook_deposit_ledger_conflict");
   }else if(record.quote_id&&["client_advance","client_balance"].includes(record.payment_type)){
    const paid=await env.DB.prepare("SELECT COALESCE(SUM(amount_minor),0) AS total FROM payments WHERE quote_id=? AND payment_type IN ('client_advance','client_balance') AND status='succeeded'").bind(record.quote_id).first(),quote=await env.DB.prepare("SELECT total_amount_minor,client_id FROM client_quotes WHERE id=?").bind(record.quote_id).first();
    if(!quote)return bad("Captured payment references a missing client quotation. Finance reconciliation is required.",409,"webhook_quote_missing");
    if(quote.client_id!==record.user_id)return bad("Captured payment client does not match the quotation owner.",409,"webhook_quote_client_mismatch");
    if(Number(paid?.total||0)>Number(quote.total_amount_minor))return bad("Captured client payments exceed the quotation total. Finance reconciliation is required.",409,"webhook_quote_overpayment");
    const paymentStatus=Number(paid?.total||0)>=quote.total_amount_minor?"paid":"partial";
    const updated=await env.DB.prepare("UPDATE client_quotes SET payment_status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND client_id=?").bind(paymentStatus,record.quote_id,quote.client_id).run();
    if(Number(updated.meta?.changes||0)!==1)return bad("Captured payment is recorded but the quotation summary needs reconciliation.",409,"webhook_quote_summary_conflict");
   }
  }else if(event==="payment.failed"){
   if(!entity.id||entity.status!=="failed"||entity.amount!==record.amount_minor||String(entity.currency||"").toUpperCase()!==String(record.currency||"").toUpperCase()||(record.provider_payment_id&&record.provider_payment_id!==entity.id))return bad("Failed webhook payment identity, amount, currency or status mismatch.",409,"webhook_payment_failure_mismatch");
   await env.DB.prepare("UPDATE payments SET status='failed',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('created','pending','failed')").bind(record.id).run();
  }
  return out({ok:true,processed:true});
 }
 if(m==="GET"&&p==="/v1/admin/agreements"){
  await user(req,env,["admin"]);
  const r=await env.DB.prepare("SELECT id,agreement_type,version,title,active,created_at FROM agreement_versions ORDER BY created_at DESC LIMIT 100").all();
  return out({ok:true,agreements:r.results||[]});
 }
 if(m==="POST"&&p==="/v1/admin/agreements"){
  const a=await user(req,env,["admin"]),b=await req.json(),type=txt(b.agreement_type,40),version=txt(b.version,40),title=txt(b.title,180),body=txt(b.body_markdown,30000);
  if(!["editor_master","project_specific","client_service"].includes(type)||!version||!title||!body)return bad("Agreement type, version, title and full text are required.");
  const idg=uid("agrv");
  await env.DB.prepare("INSERT INTO agreement_versions(id,agreement_type,version,title,body_markdown,active) VALUES(?,?,?,?,?,0)").bind(idg,type,version,title,body).run();
  await log(env,a.id,"agreement_version_created","agreement",idg,{agreement_type:type,version});
  return out({ok:true,agreement_id:idg,active:false,requires_legal_review:true},201);
 }
 const activateAgreement=p.match(/^\/v1\/admin\/agreements\/([\w-]+)\/activate$/);
 if(m==="POST"&&activateAgreement){
  const a=await user(req,env,["admin"]),ag=await env.DB.prepare("SELECT id,agreement_type FROM agreement_versions WHERE id=?").bind(activateAgreement[1]).first();
  if(!ag)return bad("Agreement version not found.",404);
  await env.DB.batch([
   env.DB.prepare("UPDATE agreement_versions SET active=0 WHERE agreement_type=?").bind(ag.agreement_type),
   env.DB.prepare("UPDATE agreement_versions SET active=1 WHERE id=?").bind(ag.id)
  ]);
  await log(env,a.id,"agreement_version_activated","agreement",ag.id,{agreement_type:ag.agreement_type});
  return out({ok:true,active:true,agreement_id:ag.id});
 }
 if(m==="GET"&&p==="/v1/admin/departments"){
  const a=await user(req,env,["admin"]);
  const r=await env.DB.prepare("SELECT d.id,d.name,d.status,x.access_level FROM global_admin_department_access x JOIN global_departments d ON d.id=x.department_id WHERE x.source_admin_id=? AND d.status='active' ORDER BY d.name").bind(a.source_admin_id).all();
  return out({ok:true,departments:r.results||[]});
 }
 if(m==="GET"&&p==="/v1/admin/projects"){
  const a=await user(req,env,["admin"]);
  if(!a.source_admin_id)return bad("Department access is not configured for this admin.",403,"department_access_missing");
  const r=await env.DB.prepare("SELECT p.id,p.public_project_code,p.title,p.category,p.brief,p.requirements_json,p.budget_amount_minor,p.budget_currency,p.budget_type,p.preferred_deadline,p.priority,p.status,p.department_id,GROUP_CONCAT(DISTINCT d.name) AS department_names,GROUP_CONCAT(DISTINCT dr.route_key) AS department_routes,p.created_at FROM projects p JOIN project_department_routes dr ON dr.project_id=p.id JOIN global_departments d ON d.id=dr.department_id WHERE dr.department_id IN (SELECT department_id FROM global_admin_department_access WHERE source_admin_id=?) AND p.status IN ('submitted','under_review','approved','matching','assigned','in_progress','quality_check','client_review','revision') GROUP BY p.id ORDER BY p.created_at DESC LIMIT 100").bind(a.source_admin_id).all();
  return out({ok:true,projects:r.results||[]});
 }
 const kycPreview=p.match(/^\/v1\/admin\/editors\/([\w-]+)\/kyc-preview$/);
 if(m==="GET"&&kycPreview){
  const a=await user(req,env,["admin"]);if(!await globalEditorDepartmentAllowed(env,a,kycPreview[1]))return bad("This Editor belongs to a department outside your access.",403,"department_scope_denied");const doc=await env.DB.prepare("SELECT id,r2_object_key,mime_type FROM editor_kyc_documents WHERE editor_id=? ORDER BY created_at DESC,id DESC LIMIT 1").bind(kycPreview[1]).first();
  if(!doc)return bad("KYC document not found.",404);const object=await env.MEDIA.get(doc.r2_object_key);if(!object)return bad("KYC document is missing from private storage.",404);await log(env,a.id,"editor_kyc_document_previewed","editor_kyc",doc.id,{editor_id:kycPreview[1]});
  return new Response(object.body,{headers:{"content-type":doc.mime_type,"content-disposition":"inline","cache-control":"private, no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; sandbox"}});
 }
 if(m==="GET"&&p==="/v1/admin/editors/kyc/pending"){
  const a=await user(req,env,["admin"]);const r=await env.DB.prepare("SELECT d.id,d.editor_id,d.document_type,d.mime_type,d.size_bytes,d.status,d.consent_version,d.consented_at,d.created_at,u.email,e.display_name,e.legal_name,e.public_editor_code,e.country,e.city FROM editor_kyc_documents d JOIN users u ON u.id=d.editor_id JOIN editor_profiles e ON e.user_id=d.editor_id WHERE d.status IN ('pending','in_review') AND NOT EXISTS(SELECT 1 FROM editor_kyc_documents newer WHERE newer.editor_id=d.editor_id AND (newer.created_at>d.created_at OR (newer.created_at=d.created_at AND newer.id>d.id))) AND (?='super_admin' OR e.department_id IN (SELECT da.department_id FROM global_admin_department_access da JOIN global_departments gd ON gd.id=da.department_id AND gd.status='active' WHERE da.source_admin_id=?)) ORDER BY d.created_at ASC LIMIT 100").bind(a.source_role||"",a.source_admin_id||"").all();
  return out({ok:true,documents:r.results||[]});
 }
 const kycReview=p.match(/^\/v1\/admin\/editors\/([\w-]+)\/kyc-review$/);
 if(m==="POST"&&kycReview){
  const a=await user(req,env,["admin"]);if(!await globalEditorDepartmentAllowed(env,a,kycReview[1]))return bad("This Editor belongs to a department outside your access.",403,"department_scope_denied");const b=await req.json(),status=txt(b.status,20),note=txt(b.note,1000);
  if(!["verified","rejected"].includes(status))return bad("KYC status must be verified or rejected.");if(status==="rejected"&&!note)return bad("A rejection reason is required.");
  const doc=await env.DB.prepare("SELECT id,status FROM editor_kyc_documents WHERE editor_id=? ORDER BY created_at DESC,id DESC LIMIT 1").bind(kycReview[1]).first();
  if(!doc||!['pending','in_review'].includes(doc.status))return bad("The latest KYC document is not awaiting review.",404);
  const updated=await env.DB.prepare("UPDATE editor_kyc_documents SET status=?,reviewed_by=?,reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),review_note=? WHERE id=? AND status IN ('pending','in_review')").bind(status,a.id,note||null,doc.id).run();if(!updated.meta?.changes)return bad("This KYC document was already reviewed. Refresh the queue.",409,"kyc_review_conflict");
  await log(env,a.id,"editor_kyc_reviewed","editor_kyc",doc.id,{editor_id:kycReview[1],status,note});return out({ok:true,status});
 }
 if(m==="GET"&&p==="/v1/admin/editors/verified"){
  const a=await user(req,env,["admin"]);
  const r=await env.DB.prepare("SELECT u.id,u.account_status,e.public_editor_code,e.display_name,e.country,e.city,e.languages_json,e.specializations_json FROM users u JOIN editor_profiles e ON e.user_id=u.id WHERE u.role='editor' AND u.account_status='active' AND e.verification_status='verified' AND (SELECT k.status FROM editor_kyc_documents k WHERE k.editor_id=u.id ORDER BY k.created_at DESC,k.id DESC LIMIT 1)='verified' AND (?='super_admin' OR e.department_id IN (SELECT da.department_id FROM global_admin_department_access da JOIN global_departments gd ON gd.id=da.department_id AND gd.status='active' WHERE da.source_admin_id=?)) ORDER BY e.display_name LIMIT 300").bind(a.source_role||"",a.source_admin_id||"").all();
  return out({ok:true,editors:r.results||[]});
 }
 if(m==="GET"&&p==="/v1/admin/editors/pending"){
  const a=await user(req,env,["admin"]);
  const r=await env.DB.prepare("SELECT u.id,u.email,e.public_editor_code,e.display_name,e.legal_name,e.country,e.country_code,e.state,e.district,e.city,e.village,e.postal_code,e.address_line,e.specializations_json,e.software_json,e.portfolio_url,e.verification_status,e.created_at,COALESCE((SELECT k.status FROM editor_kyc_documents k WHERE k.editor_id=u.id ORDER BY k.created_at DESC,k.id DESC LIMIT 1),'not_submitted') AS kyc_status FROM users u JOIN editor_profiles e ON e.user_id=u.id WHERE e.verification_status IN ('pending','in_review') AND (?='super_admin' OR e.department_id IN (SELECT da.department_id FROM global_admin_department_access da JOIN global_departments gd ON gd.id=da.department_id AND gd.status='active' WHERE da.source_admin_id=?)) ORDER BY e.created_at ASC LIMIT 100").bind(a.source_role||"",a.source_admin_id||"").all();
  return out({ok:true,editors:r.results||[]});
 }
 if(m==="GET"&&p==="/v1/admin/offers/ready"){
  await user(req,env,["admin"]);
  const r=await env.DB.prepare("SELECT o.id,o.project_id,o.editor_id,o.proposed_fee_minor,o.fee_currency,o.delivery_days,o.deposit_amount_minor,o.deposit_currency,o.status,p.public_project_code,p.title,e.public_editor_code,e.display_name FROM project_offers o JOIN projects p ON p.id=o.project_id JOIN editor_profiles e ON e.user_id=o.editor_id WHERE o.status='ready_for_assignment' ORDER BY o.created_at ASC LIMIT 100").all();
  return out({ok:true,offers:r.results||[]});
 }
 if(m==="GET"&&p==="/v1/admin/overview"){
  await user(req,env,["admin"]);
  const q=await env.DB.batch([env.DB.prepare("SELECT COUNT(*) n FROM projects WHERE status IN ('submitted','under_review','matching')"),env.DB.prepare("SELECT COUNT(*) n FROM users WHERE role='editor' AND account_status='pending'"),env.DB.prepare("SELECT COUNT(*) n FROM assignments WHERE status IN ('active','submitted','quality_check','revision')"),env.DB.prepare("SELECT COUNT(*) n FROM project_disputes WHERE status IN ('open','under_review')")]);
  return out({ok:true,metrics:{projects_to_review:q[0].results[0].n,editors_pending:q[1].results[0].n,active_assignments:q[2].results[0].n,open_disputes:q[3].results[0].n}});
 }
 const ev=p.match(/^\/v1\/admin\/editors\/([\w-]+)\/verify$/);
 if(m==="POST"&&ev){
  const a=await user(req,env,["admin"]);if(!await globalEditorDepartmentAllowed(env,a,ev[1]))return bad("This Editor belongs to a department outside your access.",403,"department_scope_denied");const b=await req.json();if(!["verified","rejected","in_review"].includes(b.status))return bad("Invalid verification status.");if(b.status==="verified"){const k=await env.DB.prepare("SELECT id,status FROM editor_kyc_documents WHERE editor_id=? ORDER BY created_at DESC,id DESC LIMIT 1").bind(ev[1]).first();if(!k||k.status!=="verified")return bad("The latest Editor KYC document must be verified before profile approval.",409,"kyc_required");}
  const reviewBatch=await env.DB.batch([env.DB.prepare("UPDATE editor_profiles SET verification_status=? WHERE user_id=? AND verification_status IN ('pending','in_review') AND EXISTS(SELECT 1 FROM users WHERE id=? AND role='editor')").bind(b.status,ev[1],ev[1]),env.DB.prepare("UPDATE users SET account_status=CASE WHEN ?='verified' THEN 'pending' WHEN ?='rejected' THEN 'suspended' ELSE account_status END WHERE id=? AND role='editor' AND changes()=1").bind(b.status,b.status,ev[1]),env.DB.prepare("DELETE FROM editor_sessions WHERE user_id=? AND changes()=1 AND ? IN ('verified','rejected')").bind(ev[1],b.status)]);
  if(!reviewBatch[0].meta?.changes)return bad("Editor profile is not pending review or has already changed. Refresh the queue.",409,"editor_review_conflict");
  await log(env,a.id,"editor_verification_updated","editor",ev[1],{status:b.status});return out({ok:true,status:b.status});
 }
 const cred=p.match(/^\/v1\/admin\/editors\/([\w-]+)\/credentials$/);
 if(m==="POST"&&cred){
 const a=await user(req,env,["admin"]);if(!await globalEditorDepartmentAllowed(env,a,cred[1]))return bad("This Editor belongs to a department outside your access.",403,"department_scope_denied");const ed=await env.DB.prepare("SELECT u.id,u.account_status,e.public_editor_code,e.verification_status FROM users u JOIN editor_profiles e ON e.user_id=u.id WHERE u.id=? AND u.role='editor' AND u.account_status IN ('pending','active') AND e.verification_status='verified' AND (SELECT k.status FROM editor_kyc_documents k WHERE k.editor_id=u.id ORDER BY k.created_at DESC,k.id DESC LIMIT 1)='verified'").bind(cred[1]).first();if(!ed||ed.verification_status!=="verified")return bad("Verify editor before issuing credentials.",409);
 const username=ed.public_editor_code.toUpperCase(),raw=crypto.getRandomValues(new Uint8Array(24)),temporaryPassword=btoa(String.fromCharCode(...raw)).replace(/\\+/g,"R").replace(/\//g,"S").replace(/=+$/,"")+"d8!",salt=crypto.getRandomValues(new Uint8Array(16)),km=await crypto.subtle.importKey("raw",new TextEncoder().encode(temporaryPassword),"PBKDF2",false,["deriveBits"]),bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:310000},km,256),salt64=btoa(String.fromCharCode(...salt)),hash=[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");
 const credentialBatch=await env.DB.batch([
  env.DB.prepare("INSERT INTO editor_credentials(user_id,username,password_salt,password_hash,must_change_password,created_by) SELECT ?,?,?,?,1,? WHERE EXISTS(SELECT 1 FROM users u JOIN editor_profiles e ON e.user_id=u.id WHERE u.id=? AND u.role='editor' AND u.account_status IN ('pending','active') AND e.verification_status='verified' AND (SELECT k.status FROM editor_kyc_documents k WHERE k.editor_id=u.id ORDER BY k.created_at DESC,k.id DESC LIMIT 1)='verified') ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,password_salt=excluded.password_salt,password_hash=excluded.password_hash,must_change_password=1,failed_attempts=0,locked_until=NULL,created_by=excluded.created_by,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(ed.id,username,salt64,hash,a.id,ed.id),
  env.DB.prepare("UPDATE users SET account_status='active' WHERE id=? AND role='editor' AND account_status IN ('pending','active') AND EXISTS(SELECT 1 FROM editor_profiles e WHERE e.user_id=users.id AND e.verification_status='verified') AND (SELECT k.status FROM editor_kyc_documents k WHERE k.editor_id=users.id ORDER BY k.created_at DESC,k.id DESC LIMIT 1)='verified' AND changes()=1").bind(ed.id),
  env.DB.prepare("DELETE FROM editor_sessions WHERE user_id=? AND changes()=1").bind(ed.id)
 ]);
 if(!credentialBatch[0].meta?.changes)return bad("Editor eligibility changed before credentials could be issued. Refresh and retry.",409,"editor_credentials_conflict");
 await log(env,a.id,"editor_credentials_issued","editor",ed.id,{username,must_change_password:true});return out({ok:true,username,temporary_password:temporaryPassword,must_change_password:true,one_time_display:true},201);
 }
 const of=p.match(/^\/v1\/admin\/projects\/([\w-]+)\/offers$/);
 if(m==="POST"&&of){
  const a=await user(req,env,["admin"]),b=await req.json(),ed=await env.DB.prepare("SELECT e.user_id FROM editor_profiles e JOIN users u ON u.id=e.user_id WHERE e.user_id=? AND e.verification_status='verified' AND u.account_status='active'").bind(b.editor_id).first();
  if(!ed)return bad("Only verified editors can receive offers.",409);
  const fee=amt(b.proposed_fee_minor),dep=amt(b.deposit_amount_minor),cur=txt(b.fee_currency,3).toUpperCase(),dc=txt(b.deposit_currency,3).toUpperCase();
  if(!fee||!dep||!/^[A-Z]{3}$/.test(cur)||!/^[A-Z]{3}$/.test(dc)||!Number.isInteger(b.delivery_days)||b.delivery_days<1)return bad("Valid fee, deposit, currency and delivery days are required.");
  const pr=await env.DB.prepare("SELECT id,status FROM projects WHERE id=?").bind(of[1]).first();if(!pr||!["submitted","under_review","approved","matching"].includes(pr.status))return bad("Project is not ready for matching.",409);
  const countryBlock=await projectCountryFeatureBlock(env,pr.id,"orders",ed.user_id);if(countryBlock)return countryBlock;const oid=uid("off");await env.DB.prepare("INSERT INTO project_offers(id,project_id,editor_id,offer_message,proposed_fee_minor,fee_currency,delivery_days,deposit_amount_minor,deposit_currency,offer_expires_at,status) VALUES(?,?,?,?,?,?,?,?,?,?,'offered')").bind(oid,pr.id,ed.user_id,txt(b.offer_message,2000)||null,fee,cur,b.delivery_days,dep,dc,txt(b.offer_expires_at,40)||null).run();
  await env.DB.prepare("UPDATE projects SET status='matching',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(pr.id).run();await log(env,a.id,"project_offer_created","offer",oid,{project_id:pr.id,editor_id:ed.user_id});return out({ok:true,offer_id:oid,status:"offered"},201);
 }

 // In-app notifications and channel preferences. Email/WhatsApp are preference-only until providers are configured.
 if(m==="GET"&&p==="/v1/notifications"){
  const a=await user(req,env,["client","admin"]),r=await env.DB.prepare("SELECT id,channel,template_key,payload_json,status,created_at FROM notifications WHERE user_id=? AND channel='in_app' ORDER BY created_at DESC LIMIT 100").bind(a.id).all();
  const notifications=(r.results||[]).map(n=>{let payload={};try{payload=JSON.parse(n.payload_json||"{}");}catch{}return {id:n.id,title:txt(payload.title,180),body:txt(payload.body,4000),message:txt(payload.body,4000),created_at:n.created_at,read_at:n.status==="read"?n.created_at:null,status:n.status};});
  return out({ok:true,notifications});
 }
 if(m==="POST"&&/^\/v1\/notifications\/[\w-]+\/read$/.test(p)){
  const a=await user(req,env,["client","admin"]),id=p.split("/")[3],r=await env.DB.prepare("UPDATE notifications SET status='read' WHERE id=? AND user_id=? AND channel='in_app' AND status!='read'").bind(id,a.id).run();
  if(!r.meta?.changes){const exists=await env.DB.prepare("SELECT id FROM notifications WHERE id=? AND user_id=? AND channel='in_app'").bind(id,a.id).first();if(!exists)return bad("Notification not found.",404);}
  return out({ok:true,read:true});
 }
 if((m==="GET"||m==="PUT")&&p==="/v1/notifications/preferences"){
  const a=await user(req,env,["client","admin"]);
  await env.DB.prepare("INSERT OR IGNORE INTO notification_preferences(user_id) VALUES(?)").bind(a.id).run();
  if(m==="GET"){
   const preferences=await env.DB.prepare("SELECT in_app_enabled,email_enabled,whatsapp_enabled,updated_at FROM notification_preferences WHERE user_id=?").bind(a.id).first();
   return out({ok:true,preferences});
  }
  const b=await req.json(),keys=["in_app_enabled","email_enabled","whatsapp_enabled"];
  if(keys.some(k=>typeof b[k]!=="boolean"))return bad("All notification preference values must be true or false.");
  await env.DB.prepare("UPDATE notification_preferences SET in_app_enabled=?,email_enabled=?,whatsapp_enabled=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id=?").bind(b.in_app_enabled?1:0,b.email_enabled?1:0,b.whatsapp_enabled?1:0,a.id).run();
  await log(env,a.id,"notification_preferences_updated","notification_preferences",a.id,{whatsapp_opt_in:b.whatsapp_enabled});
  return out({ok:true,saved:true,preferences:{in_app_enabled:b.in_app_enabled?1:0,email_enabled:b.email_enabled?1:0,whatsapp_enabled:b.whatsapp_enabled?1:0}});
 }
 if(m==="POST"&&p==="/v1/admin/notifications"){
  const a=await user(req,env,["admin"]),b=await req.json(),recipient=txt(b.user_id,100),type=txt(b.type,60)||"admin_notice",title=txt(b.title,180),body=txt(b.body,4000);
  if(!recipient||!title||!body)return bad("Recipient, title and message are required.");
  const target=await env.DB.prepare("SELECT id,role,account_status FROM users WHERE id=?").bind(recipient).first();
  if(!target||target.account_status!=="active"||!["client","editor"].includes(target.role))return bad("Active client or editor recipient not found.",404);
  const pref=await env.DB.prepare("SELECT in_app_enabled FROM notification_preferences WHERE user_id=?").bind(recipient).first();
  if(pref&&Number(pref.in_app_enabled)===0)return bad("Recipient has disabled in-app notifications.",409,"notifications_disabled");
  const id=uid("ntf");
  await env.DB.prepare("INSERT INTO notifications(id,user_id,channel,template_key,payload_json,status,sent_at) VALUES(?,?,'in_app',?,?,'sent',strftime('%Y-%m-%dT%H:%M:%fZ','now'))").bind(id,recipient,type,JSON.stringify({title,body,source:"csa_admin"})).run();
  await log(env,a.id,"in_app_notification_sent","notification",id,{recipient_user_id:recipient,type});
  return out({ok:true,notification_id:id,channel:"in_app",status:"sent"},201);
 }
 const clientRefundDetail=p.match(/^\/v1\/client\/refunds\/([\w-]+)$/);
 if(m==="GET"&&clientRefundDetail){
  const a=await user(req,env,["client"]);
  const refund=await env.DB.prepare("SELECT id,payment_id,project_id,amount_minor,currency,reason,status,review_note,created_at,updated_at,processed_at FROM client_refund_requests WHERE id=? AND client_id=?").bind(clientRefundDetail[1],a.id).first();
  if(!refund)return bad("Refund request not found.",404);
  const events=await env.DB.prepare("SELECT action,metadata_json,created_at FROM audit_logs WHERE entity_type='client_refund' AND entity_id=? ORDER BY created_at ASC LIMIT 50").bind(refund.id).all();
  return out({ok:true,refund,history:(events.results||[]).map(x=>({action:x.action,metadata:JSON.parse(x.metadata_json||"{}"),created_at:x.created_at}))});
 }
 if(m==="GET"&&p==="/v1/client/refunds"){
  const a=await user(req,env,["client"]),r=await env.DB.prepare("SELECT id,payment_id,project_id,amount_minor,currency,reason,status,created_at,updated_at,processed_at FROM client_refund_requests WHERE client_id=? ORDER BY created_at DESC LIMIT 100").bind(a.id).all();
  return out({ok:true,refunds:r.results||[]});
 }
 if(m==="POST"&&p==="/v1/client/refunds"){
  const a=await user(req,env,["client"]),b=await req.json(),paymentId=txt(b.payment_id,100),amount=amt(b.amount_minor),currency=txt(b.currency,3).toUpperCase(),reason=txt(b.reason,2000),key=txt(req.headers.get("Idempotency-Key")||b.idempotency_key,120);
  if(!paymentId||!amount||amount<1||!/^[A-Z]{3}$/.test(currency)||reason.length<5||!key||!/^[A-Za-z0-9._:-]{8,120}$/.test(key))return bad("Payment, positive amount, currency, reason and a valid Idempotency-Key are required.");
  const prior=await env.DB.prepare("SELECT id,payment_id,client_id,amount_minor,currency,status FROM client_refund_requests WHERE idempotency_key=?").bind(key).first();
  if(prior){if(prior.payment_id!==paymentId||prior.client_id!==a.id)return bad("Idempotency key was already used for another request.",409);return out({ok:true,refund:prior,replayed:true});}
  const payment=await env.DB.prepare("SELECT id,user_id,project_id,amount_minor,currency,payment_type,status FROM payments WHERE id=? AND user_id=?").bind(paymentId,a.id).first();
  if(!payment||!["client_advance","client_balance"].includes(payment.payment_type))return bad("Eligible CSA client payment not found.",404);
  if(payment.status!=="succeeded"&&payment.status!=="partially_refunded")return bad("Only successful payments can be submitted for refund.",409);
  if(String(payment.currency).toUpperCase()!==currency)return bad("Refund currency must match the original payment.",409);
  const id=uid("crf");
  try{
   // The refundable-balance test and insert are one SQL statement, preventing concurrent requests from reserving more than the paid amount.
   const inserted=await env.DB.prepare("INSERT INTO client_refund_requests(id,payment_id,client_id,project_id,amount_minor,currency,reason,status,idempotency_key,requested_by) SELECT ?,p.id,?,p.project_id,?,?,?,'requested',?,? FROM payments p WHERE p.id=? AND p.user_id=? AND p.payment_type IN ('client_advance','client_balance') AND p.status IN ('succeeded','partially_refunded') AND UPPER(p.currency)=? AND ? <= p.amount_minor-COALESCE((SELECT SUM(r.amount_minor) FROM client_refund_requests r WHERE r.payment_id=p.id AND r.status NOT IN ('rejected','failed','cancelled')),0) RETURNING id").bind(id,a.id,amount,currency,reason,key,a.id,paymentId,a.id,currency,amount).first();
   if(!inserted)return bad("Refund amount exceeds the remaining refundable balance or payment is no longer eligible.",409,"refund_amount_exceeded");
  }catch(e){if(String(e.message||"").includes("UNIQUE")){const duplicate=await env.DB.prepare("SELECT id,payment_id,client_id,amount_minor,currency,status FROM client_refund_requests WHERE idempotency_key=?").bind(key).first();if(duplicate){if(duplicate.client_id!==a.id||duplicate.payment_id!==paymentId)return bad("Idempotency key was already used for another request.",409);return out({ok:true,refund:duplicate,replayed:true});}}throw e;}
  await log(env,a.id,"client_refund_requested","client_refund",id,{payment_id:paymentId,amount_minor:amount,currency});
  return out({ok:true,refund:{id,payment_id:paymentId,amount_minor:amount,currency,status:"requested"}},201);
 }
 const adminClientRefundDetail=p.match(/^\/v1\/admin\/client-refunds\/([\w-]+)$/);
 if(m==="GET"&&adminClientRefundDetail){
  const a=await user(req,env,["admin"]);
  const refund=await env.DB.prepare("SELECT r.id,r.payment_id,r.client_id,r.project_id,r.amount_minor,r.currency,r.reason,r.status,r.review_note,r.reviewed_by,r.provider_refund_id,r.provider_response_json,r.created_at,r.updated_at,r.processed_at,u.email AS client_email,p.provider,p.provider_payment_id,p.status AS payment_status,p.amount_minor AS payment_amount_minor,p.currency AS payment_currency FROM client_refund_requests r JOIN users u ON u.id=r.client_id JOIN payments p ON p.id=r.payment_id WHERE r.id=?").bind(adminClientRefundDetail[1]).first();
  if(!refund)return bad("Client refund request not found.",404);
  const events=await env.DB.prepare("SELECT actor_user_id,action,metadata_json,created_at FROM audit_logs WHERE entity_type='client_refund' AND entity_id=? ORDER BY created_at ASC LIMIT 100").bind(refund.id).all();
  return out({ok:true,refund,history:(events.results||[]).map(x=>({actor_user_id:x.actor_user_id,action:x.action,metadata:JSON.parse(x.metadata_json||"{}"),created_at:x.created_at}))});
 }
 if(m==="GET"&&p==="/v1/admin/client-refunds"){
  const a=await user(req,env,["admin"]),r=await env.DB.prepare("SELECT r.id,r.payment_id,r.client_id,r.project_id,r.amount_minor,r.currency,r.reason,r.status,r.created_at,r.updated_at,u.email AS client_email FROM client_refund_requests r JOIN users u ON u.id=r.client_id ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'under_review' THEN 1 ELSE 2 END,r.created_at ASC LIMIT 200").all();
  return out({ok:true,refunds:r.results||[]});
 }
 const clientRefundReview=p.match(/^\/v1\/admin\/client-refunds\/([\w-]+)$/);
 if(m==="PATCH"&&clientRefundReview){
  const a=await user(req,env,["admin"]),b=await req.json(),action=txt(b.action,30),note=txt(b.review_note,1000);
  const transitions={under_review:"under_review",approve:"approved",reject:"rejected",start_processing:"processing"};
  if(!Object.prototype.hasOwnProperty.call(transitions,action))return bad("Action must be under_review, approve or reject.");
  if(action==="reject"&&note.length<3)return bad("A rejection reason is required.");
  const current=await env.DB.prepare("SELECT id,status FROM client_refund_requests WHERE id=?").bind(clientRefundReview[1]).first();
  if(!current)return bad("Client refund request not found.",404);
  const allowed=action==="start_processing"?current.status==="approved":["requested","under_review"].includes(current.status);if(!allowed)return bad("This refund request is not in a state that permits this action.",409);
  const next=transitions[action];
  const updated=await env.DB.prepare("UPDATE client_refund_requests SET status=?,reviewed_by=?,review_note=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status=?").bind(next,a.id,note||null,current.id,current.status).run();
  // Compare-and-set: if another reviewer decided this request first, do not report a false success or write a misleading audit event.
  if(!updated.meta?.changes)return bad("This refund request was updated by another reviewer. Refresh the queue and try again.",409,"refund_review_conflict");
  await log(env,a.id,"client_refund_"+next,"client_refund",current.id,{action,review_note:note||null,provider_refund_started:false});
  return out({ok:true,status:next,provider_refund_started:false});
 }

 const clientRefundProcess=p.match(/^\/v1\/admin\/client-refunds\/([\w-]+)\/process$/);
 if(m==="POST"&&clientRefundProcess){
  const a=await user(req,env,["admin"]);
  if(env.ENVIRONMENT!=="staging"||!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_KEY_ID.startsWith("rzp_test_"))return bad("Client refund processing is restricted to Razorpay Test Mode on Staging.",503);
  const refund=await env.DB.prepare("SELECT r.*,p.provider_payment_id,p.amount_minor AS payment_amount_minor,p.currency AS payment_currency,p.status AS payment_status,p.provider,p.payment_type FROM client_refund_requests r JOIN payments p ON p.id=r.payment_id WHERE r.id=?").bind(clientRefundProcess[1]).first();
  if(!refund)return bad("Client refund request not found.",404);
  const staleProcessingCutoff=new Date(Date.now()-10*60*1000).toISOString();
  const staleProcessing=refund.status==="processing"&&refund.updated_at&&refund.updated_at<=staleProcessingCutoff;
  if(!["approved","unknown"].includes(refund.status)&&!staleProcessing)return bad("Only approved, unknown, or processing refunds stale for at least 10 minutes can be safely retried.",409);
  if(refund.provider!=="razorpay"||!refund.provider_payment_id||!["client_advance","client_balance"].includes(refund.payment_type))return bad("Original Razorpay client payment is not eligible.",409);
  if(!["succeeded","partially_refunded"].includes(refund.payment_status))return bad("Original payment is not in a refundable captured state.",409);
  const idempotencyKey=("csa_refund_"+refund.id).replace(/[^A-Za-z0-9_-]/g,"").slice(0,36);
  const lock=await env.DB.prepare("UPDATE client_refund_requests SET status='processing',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND (status IN ('approved','unknown') OR (status='processing' AND updated_at<=?)) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.payment_id=client_refund_requests.payment_id AND other.id<>client_refund_requests.id AND other.status IN ('processing','unknown')) AND amount_minor <= (SELECT p.amount_minor-COALESCE((SELECT SUM(x.amount_minor) FROM client_refund_requests x WHERE x.payment_id=p.id AND x.status='processed' AND x.id<>client_refund_requests.id),0) FROM payments p WHERE p.id=client_refund_requests.payment_id) AND NOT EXISTS(SELECT 1 FROM editor_payouts ep JOIN project_offers eo ON eo.id=ep.offer_id WHERE eo.project_id=(SELECT project_id FROM payments WHERE id=client_refund_requests.payment_id) AND ep.status='paid')").bind(refund.id,staleProcessingCutoff).run();
  if(!lock.meta?.changes)return bad("Refund is already processing or its status changed. Refresh the queue.",409);
  const auth="Basic "+btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET);
  let providerPayment,verify;
  try{
   verify=await fetch("https://api.razorpay.com/v1/payments/"+encodeURIComponent(refund.provider_payment_id),{headers:{Authorization:auth}});
   providerPayment=await verify.json().catch(()=>({}));
  }catch(e){
   await env.DB.prepare("UPDATE client_refund_requests SET status='unknown',provider_response_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='processing'").bind(JSON.stringify({stage:"payment_verification",error:txt(String(e),1000)}),refund.id).run();
   return bad("Payment verification was interrupted. No refund was sent.",502);
  }
  if(!verify.ok||providerPayment.id!==refund.provider_payment_id||!["captured","partially_refunded"].includes(providerPayment.status)||Number(providerPayment.amount)!==Number(refund.payment_amount_minor)||String(providerPayment.currency||"").toUpperCase()!==String(refund.payment_currency||"").toUpperCase()){
   await env.DB.prepare("UPDATE client_refund_requests SET status='approved',provider_response_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='processing'").bind(JSON.stringify({stage:"payment_verification",http_status:verify.status,response:providerPayment}).slice(0,3000),refund.id).run();
   return bad("Razorpay could not verify captured payment, amount and currency. No refund was sent.",409);
  }
  let response,payload;
  try{
   response=await fetch("https://api.razorpay.com/v1/payments/"+encodeURIComponent(refund.provider_payment_id)+"/refund",{method:"POST",headers:{Authorization:auth,"Content-Type":"application/json","X-Refund-Idempotency":idempotencyKey},body:JSON.stringify({amount:Number(refund.amount_minor),notes:{csa_refund_request_id:refund.id,csa_payment_id:refund.payment_id,csa_source:"CSA Global"}})});
   payload=await response.json().catch(()=>({}));
  }catch(e){
   await env.DB.prepare("UPDATE client_refund_requests SET status='unknown',provider_response_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='processing'").bind(JSON.stringify({stage:"refund_request",error:txt(String(e),1000),idempotency_key:idempotencyKey}),refund.id).run();
   await log(env,a.id,"client_refund_unknown","client_refund",refund.id,{payment_id:refund.payment_id});
   return bad("Razorpay response was interrupted. Refund state is unknown; retry this same request to reuse its idempotency key.",502,"refund_status_unknown");
  }
  if(!response.ok||!payload.id){
   const uncertain=response.status===409||response.status>=500,next=uncertain?"unknown":"failed";
   await env.DB.prepare("UPDATE client_refund_requests SET status=?,provider_response_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='processing'").bind(next,JSON.stringify({http_status:response.status,response:payload,idempotency_key:idempotencyKey}).slice(0,3000),refund.id).run();
   await log(env,a.id,"client_refund_"+next,"client_refund",refund.id,{payment_id:refund.payment_id,http_status:response.status});
   return bad(uncertain?"Razorpay reports an uncertain or in-progress request. Reconcile before retrying.":"Razorpay rejected the refund request; review the provider response.",502,"refund_provider_response");
  }
  if(payload.payment_id!==refund.provider_payment_id||Number(payload.amount)!==Number(refund.amount_minor)||String(payload.currency||"").toUpperCase()!==String(refund.currency||"").toUpperCase()){
   await env.DB.prepare("UPDATE client_refund_requests SET provider_refund_id=?,status='unknown',provider_response_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='processing' AND (provider_refund_id IS NULL OR provider_refund_id=?) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=? AND other.id<>client_refund_requests.id) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=?)").bind(payload.id,JSON.stringify({reason:"Provider response mismatch",payment_id:payload.payment_id??null,amount:payload.amount??null,currency:payload.currency??null}).slice(0,3000),refund.id,payload.id,payload.id,payload.id).run();
   await log(env,a.id,"client_refund_unknown","client_refund",refund.id,{provider_refund_id:payload.id});
   return bad("Razorpay response mismatch. Refund status is unknown and needs reconciliation.",502,"refund_response_mismatch");
  }
  const next=payload.status==="processed"?"processed":payload.status==="failed"?"failed":"processing";
  await env.DB.prepare("UPDATE client_refund_requests SET provider_refund_id=?,status=?,provider_response_json=?,processed_at=CASE WHEN ?='processed' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE processed_at END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status NOT IN ('processed','failed','rejected','cancelled') AND (provider_refund_id IS NULL OR provider_refund_id=?) AND NOT EXISTS(SELECT 1 FROM client_refund_requests other WHERE other.provider_refund_id=? AND other.id<>client_refund_requests.id) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds other WHERE other.provider_refund_id=?)").bind(payload.id,next,JSON.stringify(payload).slice(0,3000),next,refund.id,payload.id,payload.id,payload.id).run();
  const finalRefund=await env.DB.prepare("SELECT status,provider_refund_id,amount_minor,currency FROM client_refund_requests WHERE id=? AND payment_id=?").bind(refund.id,refund.payment_id).first();
  if(!finalRefund||finalRefund.provider_refund_id!==payload.id||Number(finalRefund.amount_minor)!==Number(refund.amount_minor)||String(finalRefund.currency||"").toUpperCase()!==String(refund.currency||"").toUpperCase()){
   await log(env,a.id,"client_refund_persistence_conflict","client_refund",refund.id,{payment_id:refund.payment_id,received_provider_refund_id:payload.id,persisted_provider_refund_id:finalRefund?.provider_refund_id||null});
   return bad("Razorpay accepted the refund but CSA could not verify the exact persisted refund identity, amount and currency. Finance reconciliation is required.",409,"client_refund_persistence_conflict");
  }
  const finalStatus=finalRefund.status;
  if(finalStatus==="processed"){
   const paymentUpdate=await env.DB.prepare("UPDATE payments SET status=CASE WHEN (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')>=amount_minor THEN 'refunded' ELSE 'partially_refunded' END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status IN ('succeeded','partially_refunded','refunded') AND (SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=? AND status='processed')<=amount_minor").bind(refund.payment_id,refund.payment_id,refund.payment_id).run();
   const savedPayment=await env.DB.prepare("SELECT status,amount_minor,(SELECT COALESCE(SUM(amount_minor),0) FROM client_refund_requests WHERE payment_id=payments.id AND status='processed') AS processed_total_minor FROM payments WHERE id=?").bind(refund.payment_id).first();
   const processedTotal=Number(savedPayment?.processed_total_minor||0);
   if(processedTotal>Number(savedPayment?.amount_minor||refund.payment_amount_minor)){
    await log(env,a.id,"client_refund_over_refund_webhook","client_refund",refund.id,{payment_id:refund.payment_id,provider_refund_id:payload.id,processed_refund_total_minor:processedTotal,payment_amount_minor:savedPayment?.amount_minor??refund.payment_amount_minor});
    return bad("Processed provider refunds exceed the original payment amount. Finance reconciliation is required.",409,"client_refund_over_refunded");
   }
   if(!paymentUpdate?.meta?.changes||!savedPayment||!["partially_refunded","refunded"].includes(savedPayment.status)){
    await log(env,a.id,"client_refund_payment_conflict","client_refund",refund.id,{persisted_status:savedPayment?.status||null,processed_refund_total_minor:processedTotal});
    return bad("Client refund was processed but payment status needs Finance reconciliation.",409,"client_refund_payment_conflict");
   }
  }
  await log(env,a.id,"client_refund_"+finalStatus,"client_refund",refund.id,{payment_id:refund.payment_id,provider_refund_id:payload.id,amount_minor:refund.amount_minor,currency:refund.currency});
  return out({ok:true,refund_id:refund.id,provider_refund_id:payload.id,status:finalStatus,amount_minor:refund.amount_minor,currency:refund.currency});
 }

 if(m==="GET"&&p==="/v1/client/balance"){
  const a=await user(req,env,["client"]);
  const q=await env.DB.prepare("SELECT q.id AS quote_id,q.project_id,q.total_amount_minor,q.currency,q.status AS quote_status,q.payment_status,COALESCE(SUM(CASE WHEN p.status='succeeded' AND p.payment_type IN ('client_advance','client_balance') THEN p.amount_minor ELSE 0 END),0) AS paid_minor FROM client_quotes q LEFT JOIN payments p ON p.quote_id=q.id WHERE q.client_id=? GROUP BY q.id ORDER BY q.created_at DESC LIMIT 100").bind(a.id).all();
  const quotes=(q.results||[]).map(x=>({...x,total_amount_minor:Number(x.total_amount_minor||0),paid_minor:Number(x.paid_minor||0),balance_minor:Math.max(0,Number(x.total_amount_minor||0)-Number(x.paid_minor||0))}));
  return out({ok:true,quotes,summary:{quotes:quotes.length,total_minor:quotes.reduce((n,x)=>n+x.total_amount_minor,0),paid_minor:quotes.reduce((n,x)=>n+x.paid_minor,0),balance_minor:quotes.reduce((n,x)=>n+x.balance_minor,0)}});
 }

 if(m==="GET"&&p==="/v1/admin/finance/client-balances"){
 const a=await user(req,env,["admin"]);
 const q=await env.DB.prepare("SELECT q.id AS quote_id,q.project_id,q.client_id,u.email AS client_email,q.total_amount_minor,q.currency,q.status AS quote_status,q.payment_status,q.created_at,COALESCE(paid.paid_minor,0) AS paid_minor,MAX(0,q.total_amount_minor-COALESCE(paid.paid_minor,0)) AS balance_minor FROM client_quotes q JOIN users u ON u.id=q.client_id LEFT JOIN (SELECT quote_id,SUM(amount_minor) AS paid_minor FROM payments WHERE status='succeeded' AND payment_type IN ('client_advance','client_balance') AND quote_id IS NOT NULL GROUP BY quote_id) paid ON paid.quote_id=q.id WHERE q.total_amount_minor>COALESCE(paid.paid_minor,0) AND q.status='accepted' ORDER BY q.created_at ASC LIMIT 300").all();
 const rows=(q.results||[]).map(x=>({...x,total_amount_minor:Number(x.total_amount_minor||0),paid_minor:Number(x.paid_minor||0),balance_minor:Number(x.balance_minor||0)}));
 const totals={quotes:rows.length,amount_minor:rows.reduce((n,x)=>n+x.total_amount_minor,0),paid_minor:rows.reduce((n,x)=>n+x.paid_minor,0),outstanding_minor:rows.reduce((n,x)=>n+x.balance_minor,0)};
 const byCurrency={};for(const x of rows){const c=x.currency||"UNKNOWN";byCurrency[c]??={quotes:0,outstanding_minor:0};byCurrency[c].quotes++;byCurrency[c].outstanding_minor+=x.balance_minor;}
 await log(env,a.id,"finance_client_balances_viewed","finance","client_balances",{quotes:rows.length});
 return out({ok:true,balances:rows,summary:totals,by_currency:byCurrency,read_only:true,note:"Outstanding balance is calculated from accepted quotations minus successful captured client advance/balance payments. No payment is initiated by this endpoint."});
}

 if(m==="GET"&&p==="/v1/admin/finance/refund-summary"){
  const a=await user(req,env,["admin"]);
  const results=await env.DB.batch([
   env.DB.prepare("SELECT status,currency,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor FROM client_refund_requests GROUP BY status,currency ORDER BY currency,status"),
   env.DB.prepare("SELECT currency,COUNT(*) AS total_requests,COALESCE(SUM(amount_minor),0) AS total_amount_minor,COALESCE(SUM(CASE WHEN status='processed' THEN amount_minor ELSE 0 END),0) AS processed_amount_minor,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN amount_minor ELSE 0 END),0) AS pending_amount_minor,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN 1 ELSE 0 END),0) AS pending_records,COALESCE(SUM(CASE WHEN status IN ('failed','unknown') THEN 1 ELSE 0 END),0) AS attention_records FROM client_refund_requests GROUP BY currency ORDER BY currency"),
   env.DB.prepare("SELECT status,COUNT(*) AS records FROM client_refund_requests GROUP BY status ORDER BY status")
  ]);
  const rows=results.map(x=>x.results||[]);
  await log(env,a.id,"finance_refund_summary_viewed","finance","refund_summary",{});
  return out({ok:true,client_refunds:{by_status_and_currency:rows[0],totals_by_currency:rows[1],status_counts:rows[2]},definitions:{pending_statuses:["requested","under_review","approved","processing","unknown"],processed_status:"processed",attention_statuses:["failed","unknown"],amount_unit:"minor currency units"},read_only:true,note:"Client refund summary only. Currency totals are kept separate. No refund, transfer, or payment mutation is initiated."});
 }

 if(m==="POST"&&p==="/v1/admin/finance/editor-payouts"){
  const a=await user(req,env,["admin"]);
  let body={};try{body=await req.json();}catch{return bad("A valid JSON body is required.",400,"invalid_json");}
  const offerId=String(body.offer_id||"").trim();
  if(!/^[A-Za-z0-9_-]{4,100}$/.test(offerId))return bad("A valid accepted offer_id is required.",400,"invalid_offer_id");
  const existing=await env.DB.prepare("SELECT * FROM editor_payouts WHERE offer_id=?").bind(offerId).first();
  const eligible=await env.DB.prepare("SELECT o.id AS offer_id,o.project_id,o.editor_id,o.proposed_fee_minor AS amount_minor,o.fee_currency AS currency FROM project_offers o JOIN assignments x ON x.offer_id=o.id AND x.editor_id=o.editor_id AND x.status='completed' JOIN projects p ON p.id=o.project_id AND p.status='completed' WHERE o.id=? AND o.status='accepted' AND o.proposed_fee_minor>0 AND EXISTS(SELECT 1 FROM work_submissions s WHERE s.assignment_id=x.id AND s.qc_status='approved') LIMIT 1").bind(offerId).first();
  if(existing){
   if(!eligible||existing.project_id!==eligible.project_id||existing.editor_id!==eligible.editor_id||Number(existing.amount_minor)!==Number(eligible.amount_minor)||existing.currency!==eligible.currency)return bad("Existing payout does not match the currently accepted offer, assigned editor, approved work and fee. Finance reconciliation is required.",409,"payout_integrity_mismatch");
   return out({ok:true,payout:existing,created:false,idempotent:true});
  }
  if(!eligible)return bad("Payout can be created only for an accepted offer with QC-approved work and a positive fee.",409,"not_payout_eligible");
  const id=uid("payout");
  await env.DB.prepare("INSERT INTO editor_payouts(id,offer_id,project_id,editor_id,amount_minor,currency,status,created_by) VALUES(?,?,?,?,?,?,'pending_approval',?)").bind(id,eligible.offer_id,eligible.project_id,eligible.editor_id,eligible.amount_minor,eligible.currency,a.id).run();
  await log(env,a.id,"editor_payout_created","editor_payout",id,{offer_id:offerId,amount_minor:eligible.amount_minor,currency:eligible.currency});
  await notifyInApp(env,eligible.editor_id,"editor_payout_pending","Payout entered finance review","Your QC-approved work has been added to the Finance payout queue.",{payout_id:id,amount_minor:eligible.amount_minor,currency:eligible.currency});
  const payout=await env.DB.prepare("SELECT * FROM editor_payouts WHERE id=?").bind(id).first();
  return out({ok:true,payout,created:true},201);
 }
 const payoutAction=p.match(/^\/v1\/admin\/finance\/editor-payouts\/([\w-]+)\/(approve|mark-paid)$/);
 if(m==="POST"&&payoutAction){
  const a=await user(req,env,["admin"]);
  const payoutId=payoutAction[1],action=payoutAction[2];
  let body={};try{body=await req.json();}catch{return bad("A valid JSON body is required.",400,"invalid_json");}
  const current=await env.DB.prepare("SELECT * FROM editor_payouts WHERE id=?").bind(payoutId).first();
  if(!current)return bad("Payout record not found.",404,"payout_not_found");
  const integrity=await env.DB.prepare("SELECT o.id AS offer_id,o.project_id,o.editor_id,o.proposed_fee_minor AS amount_minor,o.fee_currency AS currency FROM project_offers o JOIN assignments x ON x.offer_id=o.id AND x.editor_id=o.editor_id AND x.status='completed' JOIN projects p ON p.id=o.project_id AND p.status='completed' WHERE o.id=? AND o.status='accepted' AND o.project_id=? AND o.editor_id=? AND o.proposed_fee_minor=? AND o.fee_currency=? AND EXISTS(SELECT 1 FROM work_submissions s WHERE s.assignment_id=x.id AND s.qc_status='approved') LIMIT 1").bind(current.offer_id,current.project_id,current.editor_id,current.amount_minor,current.currency).first();
  if(!integrity)return bad("Payout no longer matches its accepted offer, assigned editor, approved work and project records. Finance reconciliation is required before changing its status.",409,"payout_integrity_mismatch");
  if(action==="approve"){
   if(current.status==="approved"||current.status==="paid")return out({ok:true,payout:current,idempotent:true});
   if(current.status!=="pending_approval")return bad("Only pending payouts can be approved.",409,"invalid_payout_state");
   const changed=await env.DB.prepare("UPDATE editor_payouts SET status='approved',approved_by=?,approved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),note=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending_approval'").bind(a.id,body.note?String(body.note).slice(0,500):null,payoutId).run();
   if(Number(changed.meta?.changes||0)!==1)return bad("Payout status changed during approval. Refresh the Finance queue before retrying.",409,"payout_state_conflict");
   await log(env,a.id,"editor_payout_approved","editor_payout",payoutId,{amount_minor:current.amount_minor,currency:current.currency});
   await notifyInApp(env,current.editor_id,"editor_payout_approved","Payout approved","Your payout has been approved and is awaiting payment confirmation.",{payout_id:payoutId,amount_minor:current.amount_minor,currency:current.currency});
  }else{
   return bad("This legacy mark-paid route is disabled because it does not create and verify the matching payment ledger record. Use the verified Finance payout settlement action instead.",409,"legacy_payout_settlement_disabled");
  }
  const updated=await env.DB.prepare("SELECT * FROM editor_payouts WHERE id=?").bind(payoutId).first();
  const expectedStatus=action==="approve"?"approved":"paid";
  if(!updated||updated.status!==expectedStatus)return bad("Payout transition could not be verified from the persisted record. Refresh the Finance queue and reconcile before retrying.",409,"payout_state_conflict");
  return out({ok:true,payout:updated,transfer_initiated:false,note:"This records Finance approval/payment confirmation only. It does not initiate a bank or Razorpay transfer."});
 }
 if(m==="GET"&&p==="/v1/admin/finance/refund-dashboard"){
  const a=await user(req,env,["admin"]);
  const results=await env.DB.batch([
   env.DB.prepare("SELECT status,currency,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor FROM client_refund_requests GROUP BY status,currency ORDER BY currency,status"),
   env.DB.prepare("SELECT currency,COUNT(*) AS total_requests,COALESCE(SUM(amount_minor),0) AS total_amount_minor,COALESCE(SUM(CASE WHEN status='processed' THEN amount_minor ELSE 0 END),0) AS processed_amount_minor,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN amount_minor ELSE 0 END),0) AS pending_amount_minor,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN 1 ELSE 0 END),0) AS pending_records,COALESCE(SUM(CASE WHEN status IN ('failed','unknown') THEN 1 ELSE 0 END),0) AS attention_records FROM client_refund_requests GROUP BY currency ORDER BY currency"),
   env.DB.prepare("SELECT COUNT(*) AS total_records,COALESCE(SUM(CASE WHEN status IN ('requested','under_review','approved','processing','unknown') THEN 1 ELSE 0 END),0) AS pending_records,COALESCE(SUM(CASE WHEN status='processed' THEN 1 ELSE 0 END),0) AS processed_records,COALESCE(SUM(CASE WHEN status IN ('failed','unknown') THEN 1 ELSE 0 END),0) AS attention_records FROM client_refund_requests"),
   env.DB.prepare("SELECT r.id,r.payment_id,r.client_id,r.project_id,r.amount_minor,r.currency,r.reason,r.status,r.review_note,r.provider_refund_id,r.created_at,r.updated_at,u.email AS client_email FROM client_refund_requests r JOIN users u ON u.id=r.client_id ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'under_review' THEN 1 WHEN 'approved' THEN 2 WHEN 'processing' THEN 3 WHEN 'unknown' THEN 4 WHEN 'failed' THEN 5 ELSE 6 END,r.created_at DESC LIMIT 10")
  ]);
  const rows=results.map(x=>x.results||[]);
  await log(env,a.id,"finance_refund_dashboard_viewed","finance","refund_dashboard",{});
  return out({ok:true,dashboard:{status_and_currency:rows[0],currency_totals:rows[1],record_counts:rows[2][0]||{total_records:0,pending_records:0,processed_records:0,attention_records:0},priority_queue:rows[3]},meta:{queue_limit:10,amount_unit:"minor currency units",pending_statuses:["requested","under_review","approved","processing","unknown"],attention_statuses:["failed","unknown"],read_only:true},note:"Unified read-only refund dashboard data. Currency totals are not combined; no refund or transfer is initiated."});
 }

 if(m==="GET"&&p==="/v1/admin/finance/reconciliation"){
  const a=await user(req,env,["admin"]);
  const results=await env.DB.batch([
   env.DB.prepare("SELECT status,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor,currency FROM client_refund_requests GROUP BY status,currency ORDER BY status"),
   env.DB.prepare("SELECT status,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor,currency FROM editor_deposit_refunds GROUP BY status,currency ORDER BY status"),
   env.DB.prepare("SELECT status,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor,currency FROM editor_payouts GROUP BY status,currency ORDER BY status"),
   env.DB.prepare("SELECT status,COUNT(*) AS records,COALESCE(SUM(amount_minor),0) AS amount_minor,currency FROM payments GROUP BY status,currency ORDER BY status"),
   env.DB.prepare("SELECT COUNT(*) AS events FROM payment_webhook_events"),
   env.DB.prepare("SELECT id,payment_id,client_id,project_id,amount_minor,currency,reason,status,provider_refund_id,created_at,updated_at,CASE WHEN status='processing' AND updated_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now','-10 minutes') THEN 1 ELSE 0 END AS stale_processing FROM client_refund_requests WHERE status IN ('requested','under_review','approved','processing','unknown','failed') ORDER BY created_at DESC LIMIT 100"),
   env.DB.prepare("SELECT id,payment_id,editor_id,project_id,amount_minor,currency,status,provider_refund_id,created_at,updated_at FROM editor_deposit_refunds WHERE status IN ('requesting','unknown','failed','pending') ORDER BY created_at DESC LIMIT 100"),
   env.DB.prepare("SELECT id,offer_id,project_id,editor_id,amount_minor,currency,status,payment_reference,created_at,updated_at FROM editor_payouts WHERE status IN ('pending_approval','approved') ORDER BY created_at DESC LIMIT 100"),
   env.DB.prepare("SELECT r.id,r.payment_id,r.client_id,r.project_id,r.amount_minor,r.currency,r.status,r.provider_refund_id,r.updated_at,p.user_id AS payment_client_id,p.project_id AS payment_project_id,p.amount_minor AS payment_amount_minor,p.currency AS payment_currency FROM client_refund_requests r JOIN payments p ON p.id=r.payment_id WHERE r.status='processed' AND (r.provider_refund_id IS NULL OR TRIM(r.provider_refund_id)='' OR r.client_id!=p.user_id OR r.project_id!=p.project_id OR r.currency!=p.currency OR r.amount_minor<=0 OR r.amount_minor>p.amount_minor) ORDER BY r.updated_at DESC LIMIT 100"),
   env.DB.prepare("SELECT provider_refund_id,COUNT(*) AS records,GROUP_CONCAT(id) AS refund_request_ids,MIN(payment_id) AS first_payment_id,MAX(payment_id) AS last_payment_id FROM client_refund_requests WHERE provider_refund_id IS NOT NULL AND TRIM(provider_refund_id)!='' GROUP BY provider_refund_id HAVING COUNT(*)>1 ORDER BY records DESC LIMIT 100"),
   env.DB.prepare("SELECT p.id AS payment_id,p.user_id,p.amount_minor,p.currency,p.status AS payment_status,COALESCE(SUM(CASE WHEN r.status='processed' THEN r.amount_minor ELSE 0 END),0) AS processed_refund_minor,CASE WHEN COALESCE(SUM(CASE WHEN r.status='processed' THEN r.amount_minor ELSE 0 END),0)>=p.amount_minor THEN 'refunded' WHEN COALESCE(SUM(CASE WHEN r.status='processed' THEN r.amount_minor ELSE 0 END),0)>0 THEN 'partially_refunded' ELSE 'succeeded' END AS expected_payment_status FROM payments p LEFT JOIN client_refund_requests r ON r.payment_id=p.id WHERE p.payment_type IN ('client_advance','client_balance') GROUP BY p.id HAVING payment_status!=expected_payment_status ORDER BY p.updated_at DESC LIMIT 100"),
   env.DB.prepare("SELECT p.id AS payment_id,p.user_id,p.project_id,p.offer_id,p.amount_minor AS payment_amount_minor,p.currency AS payment_currency,p.status AS payment_status,r.id AS refund_id,r.editor_id,r.project_id AS refund_project_id,r.amount_minor AS refund_amount_minor,r.currency AS refund_currency,r.status AS refund_status,r.provider_refund_id,SUM(CASE WHEN d.entry_type='deposit_refunded' THEN 1 ELSE 0 END) AS refund_ledger_rows,COALESCE(SUM(CASE WHEN d.entry_type='deposit_refunded' THEN d.amount_minor ELSE 0 END),0) AS refund_ledger_amount_minor,SUM(CASE WHEN d.entry_type='deposit_released' THEN 1 ELSE 0 END) AS release_ledger_rows FROM payments p JOIN editor_deposit_refunds r ON r.payment_id=p.id LEFT JOIN deposit_ledger d ON d.payment_id=p.id AND d.entry_type IN ('deposit_refunded','deposit_released') WHERE p.payment_type='editor_security_deposit' AND (r.status='processed' OR p.status='refunded' OR d.id IS NOT NULL) GROUP BY p.id,r.id HAVING r.editor_id!=p.user_id OR r.project_id!=p.project_id OR r.amount_minor!=p.amount_minor OR r.currency!=p.currency OR r.status='processed' AND (p.status!='refunded' OR refund_ledger_rows!=1 OR refund_ledger_amount_minor!=p.amount_minor OR release_ledger_rows!=0) OR refund_ledger_rows>1 OR refund_ledger_rows>0 AND release_ledger_rows>0 ORDER BY r.updated_at DESC LIMIT 100"),
   env.DB.prepare("SELECT payment_id,COUNT(*) AS ledger_rows,COUNT(DISTINCT entry_type) AS entry_types,GROUP_CONCAT(entry_type) AS entry_type_list,COALESCE(SUM(CASE WHEN entry_type='deposit_received' THEN amount_minor ELSE 0 END),0) AS received_minor,COALESCE(SUM(CASE WHEN entry_type='deposit_locked' THEN amount_minor ELSE 0 END),0) AS locked_minor,COALESCE(SUM(CASE WHEN entry_type='deposit_refunded' THEN amount_minor ELSE 0 END),0) AS refunded_minor FROM deposit_ledger WHERE payment_id IS NOT NULL GROUP BY payment_id HAVING SUM(CASE WHEN entry_type='deposit_refunded' THEN 1 ELSE 0 END)>1 OR SUM(CASE WHEN entry_type='deposit_received' THEN 1 ELSE 0 END)>1 OR SUM(CASE WHEN entry_type='deposit_locked' THEN 1 ELSE 0 END)>1 ORDER BY ledger_rows DESC LIMIT 100"),
   env.DB.prepare("SELECT r.id,r.payment_id,r.amount_minor,r.currency,r.status,r.provider_refund_id,p.amount_minor AS payment_amount_minor,COALESCE(SUM(CASE WHEN x.status='processed' THEN x.amount_minor ELSE 0 END),0) AS processed_total_minor FROM client_refund_requests r JOIN payments p ON p.id=r.payment_id JOIN client_refund_requests x ON x.payment_id=p.id WHERE r.status='processed' GROUP BY r.id HAVING processed_total_minor>p.amount_minor ORDER BY r.updated_at DESC LIMIT 100"),
   env.DB.prepare("SELECT r.id AS refund_id,r.payment_id,r.provider_refund_id,e.event_id,e.event_type,e.payment_id AS event_payment_id,json_extract(e.payload_json,'$.refund_id') AS event_refund_id FROM client_refund_requests r JOIN payment_webhook_events e ON json_extract(e.payload_json,'$.refund_id')=r.provider_refund_id WHERE r.provider_refund_id IS NOT NULL AND e.event_type LIKE 'refund.%' AND e.payment_id!=r.payment_id ORDER BY e.processed_at DESC LIMIT 100"),
   env.DB.prepare("SELECT r.id AS refund_id,r.payment_id,r.provider_refund_id,e.event_id,e.event_type,e.payment_id AS event_payment_id,json_extract(e.payload_json,'$.refund_id') AS event_refund_id FROM editor_deposit_refunds r JOIN payment_webhook_events e ON json_extract(e.payload_json,'$.refund_id')=r.provider_refund_id WHERE r.provider_refund_id IS NOT NULL AND e.event_type LIKE 'refund.%' AND e.payment_id!=r.payment_id ORDER BY e.processed_at DESC LIMIT 100"),
   env.DB.prepare("SELECT e.event_id,e.event_type,e.payment_id,e.processed_at AS created_at,json_extract(e.payload_json,'$.refund_id') AS provider_refund_id,p.payment_type FROM payment_webhook_events e LEFT JOIN payments p ON p.id=e.payment_id WHERE e.event_type LIKE 'refund.%' AND json_extract(e.payload_json,'$.refund_id') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM client_refund_requests c WHERE c.provider_refund_id=json_extract(e.payload_json,'$.refund_id')) AND NOT EXISTS(SELECT 1 FROM editor_deposit_refunds d WHERE d.provider_refund_id=json_extract(e.payload_json,'$.refund_id')) ORDER BY e.processed_at DESC LIMIT 100"),
   env.DB.prepare("SELECT c.provider_refund_id,COUNT(DISTINCT c.id) AS client_refund_records,COUNT(DISTINCT d.id) AS editor_refund_records,GROUP_CONCAT(DISTINCT c.id) AS client_refund_ids,GROUP_CONCAT(DISTINCT d.id) AS editor_refund_ids FROM client_refund_requests c JOIN editor_deposit_refunds d ON d.provider_refund_id=c.provider_refund_id WHERE c.provider_refund_id IS NOT NULL GROUP BY c.provider_refund_id ORDER BY c.provider_refund_id LIMIT 100"),
   env.DB.prepare("SELECT json_extract(e.payload_json,'$.refund_id') AS provider_refund_id,COUNT(*) AS webhook_events,COUNT(DISTINCT e.payment_id) AS payment_records,GROUP_CONCAT(DISTINCT e.payment_id) AS payment_ids,GROUP_CONCAT(DISTINCT e.event_type) AS event_types FROM payment_webhook_events e WHERE e.event_type LIKE 'refund.%' AND json_extract(e.payload_json,'$.refund_id') IS NOT NULL GROUP BY json_extract(e.payload_json,'$.refund_id') HAVING COUNT(DISTINCT e.payment_id)>1 ORDER BY webhook_events DESC LIMIT 100"),
   env.DB.prepare("SELECT ep.id AS payout_id,ep.offer_id,ep.project_id,ep.editor_id,ep.amount_minor,ep.currency,ep.status,ep.payment_reference,ep.paid_at,ep.paid_by,COUNT(pay.id) AS matching_payment_rows,MAX(pay.id) AS payment_id,MAX(pay.amount_minor) AS payment_amount_minor,MAX(pay.currency) AS payment_currency,MAX(pay.user_id) AS payment_editor_id,MAX(pay.project_id) AS payment_project_id,MAX(pay.status) AS payment_status FROM editor_payouts ep LEFT JOIN payments pay ON pay.offer_id=ep.offer_id AND pay.payment_type='editor_payout' AND pay.provider_payment_id=ep.payment_reference WHERE ep.status='paid' GROUP BY ep.id HAVING ep.payment_reference IS NULL OR ep.payment_reference='' OR COUNT(pay.id)!=1 OR MAX(pay.status)!='succeeded' OR MAX(pay.amount_minor)!=ep.amount_minor OR MAX(pay.currency)!=ep.currency OR MAX(pay.user_id)!=ep.editor_id OR MAX(pay.project_id)!=ep.project_id ORDER BY ep.paid_at DESC LIMIT 100"),
   env.DB.prepare("SELECT ep.id,ep.offer_id,ep.status,ep.approved_by,ep.approved_at,ep.paid_by,ep.paid_at,ep.payment_reference FROM editor_payouts ep WHERE (ep.status IN ('approved','paid') AND (ep.approved_by IS NULL OR ep.approved_at IS NULL)) OR (ep.status='paid' AND (ep.paid_by IS NULL OR ep.paid_at IS NULL OR ep.payment_reference IS NULL OR TRIM(ep.payment_reference)='')) OR (ep.status!='paid' AND (ep.paid_by IS NOT NULL OR ep.paid_at IS NOT NULL OR ep.payment_reference IS NOT NULL)) ORDER BY ep.updated_at DESC LIMIT 100"),
   env.DB.prepare("SELECT offer_id,COUNT(*) AS payout_payment_rows,COUNT(DISTINCT provider_payment_id) AS distinct_payment_references,GROUP_CONCAT(id) AS payment_ids,GROUP_CONCAT(provider_payment_id) AS payment_references FROM payments WHERE payment_type='editor_payout' GROUP BY offer_id HAVING COUNT(*)>1 OR COUNT(DISTINCT provider_payment_id)>1 ORDER BY payout_payment_rows DESC LIMIT 100"),
   env.DB.prepare("SELECT LOWER(TRIM(payment_reference)) AS normalized_reference,COUNT(*) AS payout_records,COUNT(DISTINCT offer_id) AS offer_records,GROUP_CONCAT(id) AS payout_ids,GROUP_CONCAT(offer_id) AS offer_ids FROM editor_payouts WHERE status='paid' AND payment_reference IS NOT NULL AND TRIM(payment_reference)!='' GROUP BY LOWER(TRIM(payment_reference)) HAVING COUNT(*)>1 ORDER BY payout_records DESC LIMIT 100"),
   env.DB.prepare("SELECT LOWER(TRIM(provider_payment_id)) AS normalized_reference,COUNT(*) AS payment_records,COUNT(DISTINCT payment_type) AS payment_types,GROUP_CONCAT(id) AS payment_ids,GROUP_CONCAT(payment_type) AS types,GROUP_CONCAT(offer_id) AS offer_ids FROM payments WHERE provider='manual_bank_transfer' AND provider_payment_id IS NOT NULL AND TRIM(provider_payment_id)!='' GROUP BY LOWER(TRIM(provider_payment_id)) HAVING COUNT(*)>1 ORDER BY payment_records DESC LIMIT 100")
  ]);
  const rows=results.map(x=>x.results||[]);
  await log(env,a.id,"finance_reconciliation_viewed","finance","reconciliation",{});
  return out({ok:true,reconciliation:{client_refunds_by_status:rows[0],deposit_refunds_by_status:rows[1],editor_payouts_by_status:rows[2],payments_by_status:rows[3],webhook_event_count:Number(rows[4][0]?.events||0),client_refunds_needing_attention:rows[5],deposit_refunds_needing_attention:rows[6],editor_payouts_waiting:rows[7],processed_client_refunds_with_integrity_issues:rows[8],duplicate_client_provider_refund_ids:rows[9],client_payment_refund_status_mismatches:rows[10],editor_deposit_refund_ledger_mismatches:rows[11],duplicate_deposit_ledger_entries:rows[12],client_over_refunded_payments:rows[13],client_refund_webhook_payment_mismatches:rows[14],editor_refund_webhook_payment_mismatches:rows[15],unmatched_refund_webhook_events:rows[16],cross_type_duplicate_provider_refund_ids:rows[17],refund_webhook_ids_reused_across_payments:rows[18],paid_editor_payout_payment_mismatches:rows[19],editor_payout_workflow_metadata_issues:rows[20],duplicate_editor_payout_payment_records:rows[21],duplicate_editor_payout_bank_references:rows[22],reused_manual_bank_transfer_references:rows[23]},read_only:true,note:"This is a read-only reconciliation view. It does not retry refunds, initiate transfers, or alter payment records."});
 }

 if(m==="GET"&&p==="/v1/admin/finance/editor-payouts"){
  const a=await user(req,env,["admin"]);
  const q=await env.DB.prepare("SELECT ep.id,ep.offer_id,ep.project_id,ep.editor_id,ep.amount_minor,ep.currency,ep.status,ep.created_at,ep.approved_at,ep.paid_at,ep.payment_reference,ep.note,ep.approved_by,ep.paid_by,COALESCE(e.display_name,u.email) AS editor_name,u.email AS editor_email FROM editor_payouts ep JOIN users u ON u.id=ep.editor_id LEFT JOIN editor_profiles e ON e.user_id=ep.editor_id ORDER BY CASE ep.status WHEN 'pending_approval' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,ep.created_at DESC LIMIT 200").all();
  const rows=q.results||[];
  return out({ok:true,payouts:rows,summary:{count:rows.length,pending_approval:rows.filter(x=>x.status==="pending_approval").length,approved:rows.filter(x=>x.status==="approved").length,paid:rows.filter(x=>x.status==="paid").length,total_minor:rows.reduce((n,x)=>n+Number(x.amount_minor||0),0)},note:"Read-only finance queue. No bank transfer is initiated by this API."});
 }

 if(m==="GET"&&p==="/v1/admin/finance/overview"){
  const a=await user(req,env,["admin"]);
  const q=await env.DB.batch([
   env.DB.prepare("SELECT currency,COUNT(*) AS transactions,COALESCE(SUM(amount_minor),0) AS collected_minor FROM payments WHERE status='succeeded' GROUP BY currency"),
   env.DB.prepare("SELECT currency,COUNT(*) AS quotes,COALESCE(SUM(total_amount_minor),0) AS quoted_minor FROM client_quotes WHERE status IN ('sent','accepted') GROUP BY currency"),
   env.DB.prepare("SELECT currency,COUNT(*) AS requests,COALESCE(SUM(amount_minor),0) AS refund_requested_minor FROM client_refund_requests WHERE status IN ('requested','under_review','approved') GROUP BY currency"),
   env.DB.prepare("SELECT currency,COUNT(*) AS refunds,COALESCE(SUM(amount_minor),0) AS deposit_refund_minor FROM editor_deposit_refunds WHERE status IN ('requesting','processing','processed','succeeded') GROUP BY currency"),
   env.DB.prepare("SELECT COUNT(*) AS pending_client_refunds FROM client_refund_requests WHERE status IN ('requested','under_review')"),
   env.DB.prepare("SELECT COUNT(*) AS deposit_refund_records FROM editor_deposit_refunds WHERE status IN ('requesting','processing')")
  ]);
  await log(env,a.id,"finance_overview_viewed","finance","staging",{});
  return out({ok:true,read_only:true,collections:q[0].results||[],quotes:q[1].results||[],client_refunds:q[2].results||[],deposit_refunds:q[3].results||[],pending:{client_refunds:Number(q[4].results?.[0]?.pending_client_refunds||0),deposit_refunds:Number(q[5].results?.[0]?.deposit_refund_records||0)},limitations:["No editor payout transfers or paid-status ledger yet.","No client final-balance order creation route added in this phase.","Refund approvals do not imply a provider refund has executed."]});
 }
 return bad("Route not found.",404,"not_found");
}
async function cleanupExpiredMultipartUploads(env){
 const now=new Date().toISOString();
 const rows=await env.DB.prepare("SELECT id,r2_object_key,r2_upload_id FROM multipart_upload_sessions WHERE status='open' AND expires_at<=? ORDER BY expires_at LIMIT 100").bind(now).all();
 let aborted=0,failed=0,deferred=0;
 for(const session of rows.results||[]){
  try{
   // Expired leases are stale; live leases mean a part request may still be writing to R2.
   await clearExpiredMultipartPartLocks(env,session.id,now);
   const claimed=await env.DB.prepare("UPDATE multipart_upload_sessions SET status='aborted',active_parts=0 WHERE id=? AND status='open' AND expires_at<=? AND active_parts=0 AND NOT EXISTS(SELECT 1 FROM multipart_upload_part_locks WHERE session_id=?)").bind(session.id,now,session.id).run();
   if(Number(claimed.meta?.changes||0)!==1){deferred++;continue;}
   try{
    await env.MEDIA.resumeMultipartUpload(session.r2_object_key,session.r2_upload_id).abort();
    aborted++;
   }catch(storageError){
    await env.DB.prepare("UPDATE multipart_upload_sessions SET status='unknown' WHERE id=? AND status='aborted'").bind(session.id).run();
    throw storageError;
   }
  }catch(error){
   failed++;
   console.warn(JSON.stringify({event:"multipart_cleanup_abort_failed",session_id:session.id,error:String(error?.message||error)}));
  }
 }
 console.log(JSON.stringify({event:"multipart_cleanup_completed",checked:(rows.results||[]).length,aborted,deferred,failed,at:now}));
 return {checked:(rows.results||[]).length,aborted,deferred,failed};
}
async function cleanupExpiredEditorSessions(env){
 const r=await env.DB.prepare("DELETE FROM editor_sessions WHERE expires_at<=?").bind(new Date().toISOString()).run();
 const deleted=Number(r.meta?.changes||0);
 const nonceResult=await env.DB.prepare("DELETE FROM admin_sync_nonces WHERE expires_at<=?").bind(Math.floor(Date.now()/1000)).run();
 const expiredNonces=Number(nonceResult.meta?.changes||0);
 console.log(JSON.stringify({event:"auth_cleanup_completed",deleted_sessions:deleted,expired_admin_nonces:expiredNonces,at:new Date().toISOString()}));
 return {deleted_sessions:deleted,expired_admin_nonces:expiredNonces};
}
export default {async scheduled(controller,env){
 if(!env.MEDIA||!env.DB)throw new Error("Cleanup requires the staging R2 and D1 bindings.");
 const id=crypto.randomUUID(),started=new Date().toISOString();
 await env.DB.prepare("INSERT INTO multipart_cleanup_runs(id,started_at,status) VALUES(?,?,'running')").bind(id,started).run();
 try{
  const result=await cleanupExpiredMultipartUploads(env);await cleanupExpiredEditorSessions(env);const finished=new Date().toISOString(),status=result.failed||result.deferred?"partial":"success";
  await env.DB.prepare("UPDATE multipart_cleanup_runs SET finished_at=?,status=?,checked=?,aborted=?,failed=? WHERE id=?").bind(finished,status,result.checked,result.aborted,result.failed,id).run();
 }catch(error){
  const message=String(error?.message||"Cleanup failed").slice(0,500);
  await env.DB.prepare("UPDATE multipart_cleanup_runs SET finished_at=?,status='failed',error_message=? WHERE id=?").bind(new Date().toISOString(),message,id).run();
  throw error;
 }
},async fetch(req,env){
 // File uploads use PUT; include it in CORS so browser preflight succeeds for client and editor uploads.
 const origin=req.headers.get("Origin")||"",allowed=(env.ALLOWED_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean),ch={"x-robots-tag":"noindex, nofollow, noarchive","vary":"Origin","access-control-allow-methods":"GET,POST,PUT,PATCH,OPTIONS","access-control-allow-headers":"Authorization,Content-Type,X-File-Name,X-Submission-Notes,X-CSA-Video-Title,X-CSA-Video-Description,X-CSA-Video-Category,X-CSA-Video-Rights-Confirmed,X-CSA-Terms-Accepted,X-CSA-Terms-Version,X-CSA-KYC-Document-Type,X-CSA-KYC-Consent,X-CSA-KYC-Consent-Version","access-control-max-age":"86400"};
 if(allowed.includes(origin)||/^https:\/\/([a-z0-9-]+\.)?csa-global-staging\.pages\.dev$/i.test(origin))ch["access-control-allow-origin"]=origin;
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:ch});
 try{const r=await handle(req,env),h=new Headers(r.headers);Object.entries(ch).forEach(([k,v])=>h.set(k,v));return new Response(r.body,{status:r.status,headers:h});}
 catch(e){const auth=/token|identity|account is|role is|verified email/i.test(e.message||"");return new Response(JSON.stringify({ok:false,error:{code:auth?"auth_error":"server_error",message:auth?e.message:"Request failed safely."}}),{status:auth?401:500,headers:{...H,...ch}});}
}};