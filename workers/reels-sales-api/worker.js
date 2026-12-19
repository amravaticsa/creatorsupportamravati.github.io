const GRAPH_VERSION = "v26.0";
const PRICE_PAISE = { basic: 29900, advanced: 59900 };
// Isolated preview origin for staging checkout tests; production domain remains unchanged.
const ORIGIN = "https://feature-reels-sales-funnel.csa-reels-preview.pages.dev";
const CORS_HEADERS = {"access-control-allow-origin":"https://feature-reels-sales-funnel.csa-reels-preview.pages.dev","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"Content-Type,Authorization","access-control-max-age":"86400","vary":"Origin"};
const json = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...CORS_HEADERS}});
const money = p => "₹" + (Number(p)/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const enc = new TextEncoder();
const DEFAULT_PAYMENT_API = "https://csa-reels-payment-test-api.creatorsupportamravati.workers.dev";
function paymentApiBase(env){return String(env.CSA_PAYMENT_API_URL||DEFAULT_PAYMENT_API).replace(/\/$/,"");}
function checkoutEnabled(env){
  const base=paymentApiBase(env);
  // Permit the isolated Razorpay Test API by default; require explicit opt-in for any non-test endpoint.
  return base===DEFAULT_PAYMENT_API||env.CSA_ALLOW_LIVE_PAYMENTS==="true";
}
async function hmac(secret, message) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, typeof message === "string" ? enc.encode(message) : message);
  return [...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function equal(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
function clean(v,max=500){return String(v||"").trim().slice(0,max);}
function validEmail(v){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);}
function code(){return "CSA-RL-"+crypto.randomUUID().replace(/-/g,"").toUpperCase();}
async function sendText(env,to,body){
  const r=await fetch("https://graph.facebook.com/"+GRAPH_VERSION+"/"+env.WHATSAPP_PHONE_NUMBER_ID+"/messages",{
    method:"POST",headers:{authorization:"Bearer "+env.WHATSAPP_ACCESS_TOKEN,"content-type":"application/json"},
    body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to,type:"text",text:{preview_url:true,body}})
  });
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error?.message||"WhatsApp send failed ("+r.status+")");
  return j;
}
async function sendTemplate(env,to,name,params=[]){
  if(!name) return false;
  const components=params.length?[{type:"body",parameters:params.map(v=>({type:"text",text:String(v)}))}]:[];
  const r=await fetch("https://graph.facebook.com/"+GRAPH_VERSION+"/"+env.WHATSAPP_PHONE_NUMBER_ID+"/messages",{
    method:"POST",headers:{authorization:"Bearer "+env.WHATSAPP_ACCESS_TOKEN,"content-type":"application/json"},
    body:JSON.stringify({messaging_product:"whatsapp",to,type:"template",template:{name,language:{code:env.WHATSAPP_TEMPLATE_LANGUAGE||"en"},components}})
  });
  if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.error?.message||"WhatsApp template failed");}
  return true;
}
async function razorpay(env,path,body){
  const auth="Basic "+btoa(env.RAZORPAY_KEY_ID+":"+env.RAZORPAY_KEY_SECRET);
  const r=await fetch("https://api.razorpay.com/v1/"+path,{method:"POST",headers:{authorization:auth,"content-type":"application/json"},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error?.description||"Razorpay request failed ("+r.status+")");
  return j;
}
async function createLink(env,order,kind){
  const amount=kind==="advance"?Number(order.advance_paise):Number(order.balance_paise);
  if(amount<=0) throw new Error("No balance is due");
  const short_url=ORIGIN+"/reels-checkout.html?orderCode="+encodeURIComponent(order.order_code)+"&stage="+kind;
  if(kind==="advance") await env.DB.prepare("UPDATE reels_orders SET advance_link_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(short_url,order.id).run();
  else await env.DB.prepare("UPDATE reels_orders SET balance_link_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(short_url,order.id).run();
  return {short_url};
}
async function paymentApi(env,path,payload){
  const init={method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)};
  // Prefer a Cloudflare service binding for worker-to-worker calls; it avoids
  // routing the internal request back through the public workers.dev hostname.
  const r=env.PAYMENT_API
    ? await env.PAYMENT_API.fetch(new Request("https://payment-api.internal"+path,init))
    : await fetch(paymentApiBase(env)+path,init);
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.detail||j.error||"CSA payment service failed ("+r.status+")");
  return j;
}
function randomDraft(){
  const b=crypto.getRandomValues(new Uint8Array(6));
  return "DRAFT-"+Array.from(b,x=>x.toString(16).padStart(2,"0")).join("").toUpperCase();
}
async function checkoutCreate(env,body){
  const order=await env.DB.prepare("SELECT * FROM reels_orders WHERE order_code=?").bind(clean(body.orderCode,40)).first();
  if(!order) return json({error:"Order not found"},404);
  if(!checkoutEnabled(env)) return json({error:"Checkout is disabled until a safe test Payment API or explicit live-payment approval is configured."},503);
  if(!["advance","balance"].includes(body.stage)) return json({error:"Invalid payment stage"},400);
  const stage=body.stage;
  const expectedStatus=stage==="advance"?"awaiting_advance":"balance_due";
  if(order.status!==expectedStatus) return json({error:"This payment stage is not currently due"},409);
  const existing=stage==="advance"?order.advance_payment_order_id:order.balance_payment_order_id;
  const existingKey=stage==="advance"?order.advance_payment_key_id:order.balance_payment_key_id;
  const existingDraft=stage==="advance"?order.advance_payment_draft_code:order.balance_payment_draft_code;
  const amount=stage==="advance"?Number(order.advance_paise):Number(order.balance_paise);
  if(existing){
    if(!existingKey) return json({error:"Checkout is being prepared. Wait a moment and refresh, or contact CSA if this continues."},409);
    return json({keyId:existingKey,orderId:existing,amount,currency:"INR",businessName:"Creator Support Amravati",description:"CSA Reels Editing "+stage+" · "+order.order_code,customer:{name:order.customer_name,email:order.customer_email,contact:order.wa_id},stage,orderCode:order.order_code});
  }
  if(existingDraft) return json({error:"A secure checkout is already being prepared. Please wait briefly and refresh this page; if it remains unavailable, contact CSA before trying again."},409);
  if(amount<=0) return json({error:"No payment is due"},409);
  const draftCode=randomDraft();
  const reserve=stage==="advance"
    ? await env.DB.prepare("UPDATE reels_orders SET advance_payment_draft_code=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=? AND advance_payment_order_id IS NULL AND advance_payment_draft_code IS NULL").bind(draftCode,order.id,expectedStatus).run()
    : await env.DB.prepare("UPDATE reels_orders SET balance_payment_draft_code=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=? AND balance_payment_order_id IS NULL AND balance_payment_draft_code IS NULL").bind(draftCode,order.id,expectedStatus).run();
  if(!reserve.meta?.changes) return json({error:"Another checkout request is being prepared. Refresh this page in a few seconds."},409);
  try{
    const created=await paymentApi(env,"/api/create-order",{totalAmount:amount/100,paymentStage:stage,orderCode:order.order_code,projectTotalAmount:Number(order.total_paise)/100,draftCode,name:order.customer_name,email:order.customer_email,contact:order.wa_id,whatsappOptIn:false});
    if(!created.orderId||!created.keyId||Number(created.amount)!==amount) throw new Error("Payment service returned an unexpected order amount");
    const save=stage==="advance"
      ? await env.DB.prepare("UPDATE reels_orders SET advance_payment_order_id=?,advance_payment_key_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND advance_payment_draft_code=? AND advance_payment_order_id IS NULL").bind(created.orderId,created.keyId,order.id,draftCode).run()
      : await env.DB.prepare("UPDATE reels_orders SET balance_payment_order_id=?,balance_payment_key_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND balance_payment_draft_code=? AND balance_payment_order_id IS NULL").bind(created.orderId,created.keyId,order.id,draftCode).run();
    if(!save.meta?.changes) throw new Error("Checkout was created but could not be attached to the CSA order. Contact CSA before making another payment.");
    return json({keyId:created.keyId,orderId:created.orderId,amount:created.amount,currency:created.currency,businessName:created.businessName,description:"CSA Reels Editing "+stage+" · "+order.order_code,customer:{name:order.customer_name,email:order.customer_email,contact:order.wa_id},stage,orderCode:order.order_code});
  }catch(e){
    if(stage==="advance") await env.DB.prepare("UPDATE reels_orders SET advance_payment_draft_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND advance_payment_draft_code=? AND advance_payment_order_id IS NULL").bind(order.id,draftCode).run();
    else await env.DB.prepare("UPDATE reels_orders SET balance_payment_draft_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND balance_payment_draft_code=? AND balance_payment_order_id IS NULL").bind(order.id,draftCode).run();
    throw e;
  }
}
async function checkoutVerify(env,body){
  const order=await env.DB.prepare("SELECT * FROM reels_orders WHERE order_code=?").bind(clean(body.orderCode,40)).first();
  if(!order) return json({error:"Order not found"},404);
  if(!["advance","balance"].includes(body.stage)) return json({error:"Invalid payment stage"},400);
  const stage=body.stage;
  const expectedId=stage==="advance"?order.advance_payment_order_id:order.balance_payment_order_id;
  const expectedAmount=stage==="advance"?Number(order.advance_paise):Number(order.balance_paise);
  if(!expectedId||body.razorpay_order_id!==expectedId) return json({error:"Payment order does not match this CSA order"},400);
  const verified=await paymentApi(env,"/api/verify-payment",{razorpay_order_id:body.razorpay_order_id,razorpay_payment_id:body.razorpay_payment_id,razorpay_signature:body.razorpay_signature});
  if(verified.verified!==true||verified.recorded!==true||verified.paymentStatus!=="captured") return json({error:verified.message||"Payment has not been captured and verified"},409);
  if(stage==="advance"){
    const updated=await env.DB.prepare("UPDATE reels_orders SET advance_payment_id=?,status='advance_paid',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='awaiting_advance'").bind(body.razorpay_payment_id,order.id).run();
    if(!updated.meta?.changes) return json({received:true,alreadyProcessed:true});
    if(!String(order.brief||"").startsWith("SYNTHETIC TEST ORDER")){
      await sendText(env,order.wa_id,"Advance payment received and verified ✅\\n\\nOrder: "+order.order_code+"\\nAdvance paid: "+money(expectedAmount)+"\\nBalance due before final delivery: "+money(order.balance_paise)+"\\n\\nPlease share your original video footage and editing instructions with our team.");
    }
  }else{
    const updated=await env.DB.prepare("UPDATE reels_orders SET balance_payment_id=?,status='fully_paid',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='balance_due'").bind(body.razorpay_payment_id,order.id).run();
    if(!updated.meta?.changes) return json({received:true,alreadyProcessed:true});
    if(!String(order.brief||"").startsWith("SYNTHETIC TEST ORDER")){
      await sendText(env,order.wa_id,"Final balance payment verified ✅\\nOrder: "+order.order_code+"\\nYour payment is complete. Thank you for choosing Creator Support Amravati!");
    }
  }
  return json({received:true,verified:true,stage,orderCode:order.order_code,paymentId:body.razorpay_payment_id});
}
async function begin(env,wa){
  await env.DB.prepare("INSERT INTO reels_conversations (wa_id,state,data_json,updated_at) VALUES (?,'package','{}',CURRENT_TIMESTAMP) ON CONFLICT(wa_id) DO UPDATE SET state='package',data_json='{}',updated_at=CURRENT_TIMESTAMP").bind(wa).run();
  await sendText(env,wa,"Welcome to Creator Support Amravati! 🎬\n\nReels Editing packages:\n1️⃣ Basic Editing — ₹299 per Reel\n2️⃣ Advanced Editing — ₹599 per Reel\n\nReply 1 or 2 to select your package.\nType MENU anytime to restart.");
}
async function handleMessage(env,wa,text){
  const msg=clean(text,1000),lower=msg.toLowerCase();
  const booking=msg.match(/^BOOK_REELS\|(basic|advanced)\|(\d{1,2})$/i);
  if(booking){
    const quantity=Number(booking[2]);
    if(quantity>=1&&quantity<=50){
      const pkg=booking[1].toLowerCase();
      const rate=PRICE_PAISE[pkg];
      const data={package:pkg,quantity,rate_paise:rate,total_paise:quantity*rate};
      await env.DB.prepare("INSERT INTO reels_conversations (wa_id,state,data_json,updated_at) VALUES (?,'name',?,CURRENT_TIMESTAMP) ON CONFLICT(wa_id) DO UPDATE SET state='name',data_json=excluded.data_json,updated_at=CURRENT_TIMESTAMP").bind(wa,JSON.stringify(data)).run();
      await sendText(env,wa,`Welcome to Creator Support Amravati! 🎬\n\nSelected: ${pkg==="basic"?"Basic Editing — ₹299/Reel":"Advanced Editing — ₹599/Reel"}\nQuantity: ${quantity} Reel(s)\nEstimated total: ${money(data.total_paise)}\n\nPlease enter your full name to continue.`);
      return;
    }
  }
  if(["hi","hello","hey","start","menu","reels","price","pricing"].includes(lower)){await begin(env,wa);return;}
  let row=await env.DB.prepare("SELECT state,data_json FROM reels_conversations WHERE wa_id=?").bind(wa).first();
  if(!row){await begin(env,wa);return;}
  let data={};try{data=JSON.parse(row.data_json||"{}")}catch{}
  const save=async(state)=>env.DB.prepare("UPDATE reels_conversations SET state=?,data_json=?,updated_at=CURRENT_TIMESTAMP WHERE wa_id=?").bind(state,JSON.stringify(data),wa).run();
  if(lower==="cancel"){await begin(env,wa);return;}
  if(row.state==="package"){
    if(!["1","2","basic","advanced"].includes(lower)){await sendText(env,wa,"Please reply 1 for Basic (₹299/Reel) or 2 for Advanced (₹599/Reel).");return;}
    data.package=(lower==="1"||lower==="basic")?"basic":"advanced";
    await save("quantity");
    await sendText(env,wa,"Selected: "+(data.package==="basic"?"Basic Editing — ₹299/Reel":"Advanced Editing — ₹599/Reel")+"\n\nHow many Reels do you need? Reply with a number from 1 to 50.");
    return;
  }
  if(row.state==="quantity"){
    const q=Number(msg);
    if(!Number.isInteger(q)||q<1||q>50){await sendText(env,wa,"Enter a whole number from 1 to 50.");return;}
    data.quantity=q;data.rate_paise=PRICE_PAISE[data.package];data.total_paise=q*data.rate_paise;
    await save("name");await sendText(env,wa,"Great. Your estimated total is "+money(data.total_paise)+".\n\nPlease enter your full name.");
    return;
  }
  if(row.state==="name"){
    if(msg.length<2){await sendText(env,wa,"Please enter your full name.");return;}
    data.name=msg;await save("email");await sendText(env,wa,"Thanks, "+data.name+". Please enter your email address for the order receipt.");
    return;
  }
  if(row.state==="email"){
    if(!validEmail(msg)){await sendText(env,wa,"That email does not look valid. Please enter a valid email address.");return;}
    data.email=msg;await save("brief");await sendText(env,wa,"Briefly describe the Reel editing you need (captions, music, logo, reference style, etc.). If you have no special instructions, reply NONE.");
    return;
  }
  if(row.state==="brief"){
    data.brief=lower==="none"?"No additional instructions":msg;
    await save("video_type");
    await sendText(env,wa,"What type of video do you need edited? For example: Instagram Reel, YouTube Short, business promo, product video, talking-head, event video, or other.");
    return;
  }
  if(row.state==="video_type"){
    data.video_type=msg;
    await save("language");
    await sendText(env,wa,"Which language should we use for captions, titles or on-screen text? (Hindi, Marathi, English, bilingual, or another language.)");
    return;
  }
  if(row.state==="language"){
    data.language=msg;
    await save("location");
    await sendText(env,wa,"Which city and state are you contacting us from? This helps us coordinate footage and delivery.");
    return;
  }
  if(row.state==="location"){
    data.location=msg;
    await save("platform");
    await sendText(env,wa,"Where will you publish this video, and what is its purpose? (Instagram, YouTube, Facebook, WhatsApp, advertisement, brand awareness, etc.)");
    return;
  }
  if(row.state==="platform"){
    data.platform_purpose=msg;
    data.orderCode=code();
    data.total_paise=data.quantity*PRICE_PAISE[data.package];
    data.advance_paise=Math.round(data.total_paise/2);
    data.balance_paise=data.total_paise-data.advance_paise;
    await save("confirm");
    await sendText(env,wa,"Please confirm your quotation before payment:\n\nOrder reference: "+data.orderCode+"\nPackage: "+(data.package==="basic"?"Basic Editing":"Advanced Editing")+"\nQuantity: "+data.quantity+" Reel(s)\nRate: "+money(PRICE_PAISE[data.package])+" / Reel\nVideo type: "+data.video_type+"\nLanguage: "+data.language+"\nLocation: "+data.location+"\nPlatform / purpose: "+data.platform_purpose+"\nEditing brief: "+data.brief+"\nTotal: "+money(data.total_paise)+"\n50% advance: "+money(data.advance_paise)+"\nBalance before final delivery: "+money(data.balance_paise)+"\n\nReply YES to accept and receive the secure Razorpay payment link, or NO to cancel.");
    return;
  }
  if(row.state==="confirm"){
    if(!["yes","y","1"].includes(lower)){if(["no","n","cancel"].includes(lower)){await begin(env,wa);return;}await sendText(env,wa,"Reply YES to accept this quotation or NO to cancel it.");return;}
    // Atomically claim the confirmation so distinct Meta message IDs cannot create duplicate orders.
    const claim=await env.DB.prepare("UPDATE reels_conversations SET state='processing_order',updated_at=CURRENT_TIMESTAMP WHERE wa_id=? AND state='confirm'").bind(wa).run();
    if(!claim.meta?.changes){await sendText(env,wa,"Your order confirmation is already being processed. Please wait for the order details.");return;}
    let orderCreated=false;
    try{
      const id=crypto.randomUUID(),orderCode=data.orderCode,rate=PRICE_PAISE[data.package],total=data.total_paise,advance=data.advance_paise,balance=data.balance_paise;
      await env.DB.prepare("INSERT INTO reels_orders (id,order_code,wa_id,customer_name,customer_email,package,quantity,rate_paise,total_paise,advance_paise,balance_paise,brief,video_type,language,location,platform_purpose,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'awaiting_advance')").bind(id,orderCode,wa,data.name,data.email,data.package,data.quantity,rate,total,advance,balance,data.brief,data.video_type,data.language,data.location,data.platform_purpose).run();
      orderCreated=true;
      await save("ordered");
      const order={id,order_code:orderCode,wa_id:wa,customer_name:data.name,customer_email:data.email,package:data.package,quantity:data.quantity,rate_paise:rate,total_paise:total,advance_paise:advance,balance_paise:balance};
      const link=await createLink(env,order,"advance");
      await sendText(env,wa,"Quotation accepted. Order: "+orderCode+"\\nPay 50% advance ("+money(advance)+") securely using Razorpay:\\n"+link.short_url+"\\n\\nThe remaining "+money(balance)+" is payable before final delivery. Order confirmation follows verified payment.");
    }catch(error){
      // Release only if the order insert did not commit; never reopen confirmation after order creation.
      if(!orderCreated) await env.DB.prepare("UPDATE reels_conversations SET state='confirm',updated_at=CURRENT_TIMESTAMP WHERE wa_id=? AND state='processing_order'").bind(wa).run();
      throw error;
    }
    return;
  }
  if(row.state==="processing_order"){await sendText(env,wa,"Your order confirmation is being processed. Please wait for the order details; do not send YES again.");return;}
  if(row.state==="ordered"){
    const pending=await env.DB.prepare("SELECT * FROM reels_orders WHERE wa_id=? AND status='awaiting_advance' ORDER BY created_at DESC LIMIT 1").bind(wa).first();
    if(pending&&!pending.advance_link_id){
      const link=await createLink(env,pending,"advance");
      await sendText(env,wa,"Your secure Razorpay advance link is ready for order "+pending.order_code+":\\n"+link.short_url);
      return;
    }
    await sendText(env,wa,"Your order is in our system. If you have already paid, please wait for the verified payment confirmation. To create another quotation, reply MENU.");
    return;
  }
  await begin(env,wa);
}
async function inbound(env,payload){
  for(const entry of payload.entry||[]) for(const change of entry.changes||[]){
    const value=change.value||{};
    for(const m of value.messages||[]){
      const wa=String(m.from||""),messageId=String(m.id||"");
      if(!/^\d{10,15}$/.test(wa)||!messageId) continue;
      const seen=await env.DB.prepare("INSERT OR IGNORE INTO reels_inbound_messages (message_id,wa_id) VALUES (?,?)").bind(messageId,wa).run();
      if(!seen.meta?.changes) continue;
      try{
        if(m.type==="text") await handleMessage(env,wa,m.text?.body||"");
        else await sendText(env,wa,"Thanks! Please send your answer as text so I can continue the Reels Editing quotation. Type MENU to restart.");
      }catch(error){
        await env.DB.prepare("DELETE FROM reels_inbound_messages WHERE message_id=?").bind(messageId).run();
        throw error;
      }
    }
  }
}
async function adminAction(request,env){
  const token=request.headers.get("authorization")||"";
  if(!env.CSA_ADMIN_TOKEN||!equal(token,"Bearer "+env.CSA_ADMIN_TOKEN)) return json({error:"Unauthorized"},401);
  let b;try{b=await request.json()}catch{return json({error:"Invalid JSON"},400)}
  const order=await env.DB.prepare("SELECT * FROM reels_orders WHERE order_code=?").bind(clean(b.orderCode,40)).first();
  if(!order)return json({error:"Order not found"},404);
  if(b.action==="balance_link"){
    const allowedFrom=["advance_paid","editing_started","preview_shared"];
    if(!allowedFrom.includes(order.status))return json({error:"Balance checkout is available only after the advance payment has been verified and before the order is fully paid"},409);
    const link=await createLink(env,order,"balance");
    const moved=await env.DB.prepare("UPDATE reels_orders SET status='balance_due',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=?").bind(order.id,order.status).run();
    if(!moved.meta?.changes)return json({error:"Order status changed while the balance checkout was being prepared. Refresh the order before retrying."},409);
    await sendText(env,order.wa_id,"Your Reel edit is ready for final delivery. Please complete the remaining balance of "+money(order.balance_paise)+" securely here:\n"+link.short_url+"\n\nOrder: "+order.order_code);
    return json({ok:true,shortUrl:link.short_url});
  }
  if(b.action==="status"){
    const transitions={
      editing:{from:["advance_paid","editing_started","preview_shared"],to:"editing_started"},
      preview:{from:["editing_started","preview_shared"],to:"preview_shared"},
      delivered:{from:["fully_paid","delivered"],to:"delivered"}
    };
    const transition=transitions[b.status];
    if(!transition)return json({error:"Unsupported status"},400);
    if(!transition.from.includes(order.status))return json({error:b.status==="delivered"?"Final delivery is allowed only after the full balance has been verified.":"This status transition is not valid for the current order state."},409);
    if(order.status===transition.to)return json({ok:true,status:transition.to,alreadySet:true});
    const updated=await env.DB.prepare("UPDATE reels_orders SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=?").bind(transition.to,order.id,order.status).run();
    if(!updated.meta?.changes)return json({error:"Order status changed concurrently. Refresh before retrying."},409);
    const messages={editing:"Editing has started on your Reels order "+order.order_code+".",preview:"Your preview is ready. Please review it and reply with any agreed revision notes.",delivered:"Your Reels order "+order.order_code+" has been delivered. Thank you for choosing CSA!"};
    await sendText(env,order.wa_id,messages[b.status]);
    return json({ok:true,status:transition.to});
  }
  return json({error:"Unsupported action"},400);
}
export default {async fetch(request,env){
  const url=new URL(request.url);
  if(request.method==="OPTIONS") return new Response(null,{status:204,headers:CORS_HEADERS});
  if(url.pathname==="/health")return json({ok:true,service:"CSA Reels WhatsApp Sales",whatsappConfigured:!!(env.WHATSAPP_ACCESS_TOKEN&&env.WHATSAPP_PHONE_NUMBER_ID),paymentApiEndpointConfigured:!!paymentApiBase(env),checkoutEnabled:checkoutEnabled(env),databaseConfigured:!!env.DB,adminConfigured:!!env.CSA_ADMIN_TOKEN});
  if(url.pathname==="/api/whatsapp-webhook"&&request.method==="GET"){
    const q=url.searchParams,challenge=q.get("hub.challenge");
    if(q.get("hub.mode")==="subscribe"&&env.META_VERIFY_TOKEN&&equal(q.get("hub.verify_token"),env.META_VERIFY_TOKEN)&&challenge)return new Response(challenge,{headers:{"content-type":"text/plain"}});
    return new Response("Forbidden",{status:403});
  }
  if(url.pathname==="/api/whatsapp-webhook"&&request.method==="POST"){
    const raw=await request.text(),sig=request.headers.get("X-Hub-Signature-256")||"";
    if(!env.META_APP_SECRET||!equal("sha256="+await hmac(env.META_APP_SECRET,raw),sig.toLowerCase()))return json({error:"Invalid Meta signature"},401);
    let p;try{p=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400)}
    await inbound(env,p);return json({received:true});
  }
  if(url.pathname==="/api/checkout/create"&&request.method==="POST"){
    let b;try{b=await request.json()}catch{return json({error:"Invalid JSON"},400)}
    try{return await checkoutCreate(env,b)}catch(e){return json({error:e.message||"Could not create checkout"},502)}
  }
  if(url.pathname==="/api/checkout/verify"&&request.method==="POST"){
    let b;try{b=await request.json()}catch{return json({error:"Invalid JSON"},400)}
    try{return await checkoutVerify(env,b)}catch(e){return json({error:e.message||"Could not verify checkout"},502)}
  }
  if(url.pathname==="/api/admin/orders"&&request.method==="GET"){
    const token=request.headers.get("authorization")||"";
    if(!env.CSA_ADMIN_TOKEN||!equal(token,"Bearer "+env.CSA_ADMIN_TOKEN))return json({error:"Unauthorized"},401);
    const result=await env.DB.prepare("SELECT order_code,customer_name,customer_email,wa_id,package,quantity,video_type,language,location,platform_purpose,total_paise,advance_paise,balance_paise,status,created_at FROM reels_orders ORDER BY created_at DESC LIMIT 100").all();
    return json({orders:result.results||[]});
  }
  if(url.pathname==="/api/admin/order"&&request.method==="POST")return adminAction(request,env);
  return json({error:"Not found"},404);
}};
