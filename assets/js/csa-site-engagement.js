(function(){
'use strict';
if(window.__csaSiteEngagementReady)return;
window.__csaSiteEngagementReady=true;
var phone='919225515679';
var offerText='Hi CSA, I am interested in Reels Editing starting at ₹599.';
var offerUrl='https://wa.me/'+phone+'?text='+encodeURIComponent(offerText);
var path=location.pathname;
var isHome=path==='/'||/\/index\.html$/i.test(path);
function track(name,params){window.dataLayer=window.dataLayer||[];if(typeof window.gtag==='function')window.gtag('event',name,Object.assign({page_path:path},params||{}));}
function bindCoreConversionTracking(){
if(window.__csaCoreConversionTracking)return;window.__csaCoreConversionTracking=true;
document.addEventListener('click',function(e){
var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;
var href=(a.getAttribute('href')||'').trim(),label=(a.innerText||a.getAttribute('aria-label')||'').trim().slice(0,100);
if(/^tel:/i.test(href))track('phone_call',{link_url:href,link_text:label});
else if(/wa\\.me|whatsapp\\.com|api\\.whatsapp\\.com/i.test(href))track('click_whatsapp',{link_url:href.split('?')[0],link_text:label});
else if(/forms\\.gle|docs\\.google\\.com\\/forms/i.test(href))track('booking_form_open',{link_url:href,link_text:label});
},true);
}
function addStyle(){
var css=[
'#csa-floating-wa{position:fixed;right:20px;bottom:88px;z-index:9990;display:flex;align-items:center;gap:9px;padding:13px 17px;border-radius:999px;background:#128c50;color:#fff;text-decoration:none;font:800 13px/1.2 Inter,Arial,sans-serif;box-shadow:0 8px 28px #0c5f3a40}',
'#csa-floating-wa svg{width:20px;height:20px;flex:none}',
'#csa-quick-enquiry{position:fixed;right:20px;bottom:145px;z-index:9990;border:1px solid #d9bd7b;border-radius:999px;background:#fff;color:#17243b;padding:12px 16px;font:800 12px/1.2 Inter,Arial,sans-serif;box-shadow:0 8px 24px #101d3720;cursor:pointer}',
'#csa-sticky-offer{position:fixed;left:0;right:0;bottom:0;z-index:9988;display:flex;align-items:center;justify-content:center;gap:16px;padding:10px 58px 10px 18px;background:#111d37;color:#fff;box-shadow:0 -5px 22px #101d3720;font:600 13px/1.35 Inter,Arial,sans-serif}',
'#csa-sticky-offer .csa-offer-copy{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
'#csa-sticky-offer strong{color:#a9f0c5;font-weight:800}',
'#csa-sticky-offer a{display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;padding:9px 15px;border-radius:999px;background:#a9f0c5;color:#10243b;text-decoration:none;font-weight:800}',
'#csa-sticky-offer button{position:absolute;right:14px;top:50%;transform:translateY(-50%);width:30px;height:30px;border:0;border-radius:50%;background:#ffffff1c;color:#fff;font-size:20px;cursor:pointer}',
'body.csa-has-sticky-offer{padding-bottom:62px!important}',
'#csa-offer-overlay{position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(10,17,34,.62)}',
'#csa-offer-card{position:relative;width:min(100%,520px);max-height:92vh;overflow:auto;padding:30px;border:1px solid rgba(255,255,255,.55);border-radius:24px;background:linear-gradient(145deg,#fff 0%,#f4f7ff 100%);color:#171b27;box-shadow:0 28px 90px rgba(0,0,0,.3);font-family:Inter,Arial,sans-serif;text-align:left}',
'#csa-offer-card .eyebrow{display:inline-flex;padding:7px 11px;border-radius:99px;background:#e8f8ef;color:#137443;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}',
'#csa-offer-card h2{font-size:clamp(27px,6vw,38px);line-height:1.08;margin:18px 42px 10px 0;color:#111827;font-weight:800;letter-spacing:-.04em}',
'#csa-offer-card p{font-size:15px;line-height:1.65;color:#536075;margin:0 0 18px}',
'#csa-offer-card .csa-offer-price{margin:20px 0;padding:17px 18px;border-radius:17px;background:#111d37;color:#fff}',
'#csa-offer-card .csa-offer-price strong{display:block;font-size:clamp(30px,7vw,42px);line-height:1.1;letter-spacing:-.04em;color:#8df0b5}',
'#csa-offer-card ul{display:grid;grid-template-columns:1fr 1fr;gap:9px 14px;margin:18px 0;padding:0;list-style:none;color:#364257;font-size:13px}',
'#csa-offer-card li:before{content:"✓";margin-right:7px;color:#15945a;font-weight:800}',
'#csa-offer-card .csa-offer-cta{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;padding:15px 18px;border-radius:13px;background:#128c50;color:#fff;text-decoration:none;font-size:15px;font-weight:750}',
'#csa-offer-card .csa-offer-terms{margin:12px 0 0;text-align:center;font-size:11px;color:#788397}',
'#csa-offer-close{position:absolute;right:14px;top:14px;width:38px;height:38px;border:0;border-radius:50%;background:#e9edf5;color:#283247;font-size:25px;line-height:1;cursor:pointer}',
'#csa-ai-entry{width:min(1160px,calc(100% - 36px));margin:16px auto;padding:17px 20px;border:1px solid #dfe6f1;border-radius:16px;background:#f7f8ff;display:flex;align-items:center;justify-content:space-between;gap:14px;color:#17243b;font:600 13px/1.5 Inter,Arial,sans-serif}',
'#csa-ai-entry p{margin:0;color:#64748b;font-weight:500}#csa-ai-entry a{display:inline-flex;white-space:nowrap;padding:10px 15px;border-radius:999px;background:#17243b;color:#fff;text-decoration:none;font-weight:800}',
'#csa-work-showcase,#csa-client-feedback{margin:clamp(42px,7vw,84px) auto;padding:clamp(24px,4vw,48px);width:min(1160px,calc(100% - 36px));border:1px solid #e4e9f1;border-radius:24px;background:linear-gradient(145deg,#fff 0%,#f5f7fc 100%);color:#17243b;font-family:Inter,Arial,sans-serif}',
'#csa-work-showcase .csa-show-kicker,#csa-client-feedback .csa-show-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;color:#6755c7}',
'#csa-work-showcase h2,#csa-client-feedback h2{margin:10px 0;font-size:clamp(25px,4vw,38px);line-height:1.12;letter-spacing:-.04em;color:#15233c}',
'#csa-work-showcase .csa-show-intro,#csa-client-feedback .csa-show-intro{max-width:680px;color:#64748b;line-height:1.7;font-size:14px;margin:0}',
'#csa-work-showcase .csa-work-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-top:25px}',
'#csa-work-showcase .csa-work-card{display:flex;flex-direction:column;min-height:176px;padding:19px;border:1px solid #e4e9f1;border-radius:16px;background:#fff;text-decoration:none;color:#17243b}',
'#csa-work-showcase .csa-work-card .csa-work-no{font-size:11px;font-weight:900;color:#7665dc;letter-spacing:.12em}',
'#csa-work-showcase .csa-work-card strong{font-size:16px;line-height:1.35;margin:16px 0 8px}',
'#csa-work-showcase .csa-work-card span:last-child{font-size:12px;line-height:1.55;color:#718096;margin-top:auto}',
'#csa-work-showcase .csa-show-foot{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:22px;flex-wrap:wrap}',
'#csa-work-showcase .csa-show-foot p{margin:0;color:#718096;font-size:12px;line-height:1.6}',
'#csa-work-showcase .csa-show-foot a{display:inline-flex;padding:11px 16px;border-radius:10px;background:#17243b;color:#fff;text-decoration:none;font-size:13px;font-weight:800}',
'#csa-client-feedback .csa-feedback-track{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding:18px 2px 12px;scrollbar-width:thin}',
'#csa-client-feedback .csa-feedback-card{flex:0 0 min(320px,82vw);scroll-snap-align:start;padding:20px;border:1px solid #e4e9f1;border-radius:16px;background:#fff;display:flex;flex-direction:column;min-height:165px}',
'#csa-client-feedback .csa-feedback-card strong{font-size:16px;color:#17243b;margin:0 0 8px}',
'#csa-client-feedback .csa-feedback-card p{font-size:13px;line-height:1.6;color:#718096;margin:0 0 14px}',
'#csa-client-feedback .csa-feedback-card a{margin-top:auto;color:#17345e;font-size:13px;font-weight:800}',
'#csa-client-feedback .csa-slider-controls{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}',
'#csa-client-feedback .csa-slider-controls button{width:38px;height:38px;border:1px solid #dce2eb;border-radius:50%;background:#fff;color:#17243b;font-size:18px;cursor:pointer}',
'@media(max-width:850px){#csa-work-showcase .csa-work-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}',
'@media(max-width:420px){#csa-offer-card{padding:25px 21px;border-radius:20px}#csa-offer-card ul{grid-template-columns:1fr}}',
'@media(prefers-reduced-motion:no-preference){#csa-offer-card{animation:csaOfferIn .24s ease-out}@keyframes csaOfferIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}}',
'@media(max-width:560px){#csa-floating-wa{right:12px;bottom:82px;padding:11px 13px}#csa-quick-enquiry{right:12px;bottom:135px;padding:10px 12px;font-size:11px}#csa-sticky-offer{justify-content:space-between;gap:8px;padding:9px 46px 9px 12px;font-size:11px}#csa-sticky-offer .csa-offer-copy{display:block;max-width:58%}#csa-sticky-offer a{padding:9px 11px;font-size:11px}body.csa-has-sticky-offer{padding-bottom:56px!important}#csa-ai-entry{width:calc(100% - 24px);padding:14px;align-items:flex-start;flex-direction:column}#csa-work-showcase,#csa-client-feedback{width:calc(100% - 24px);padding:22px 16px;border-radius:18px}#csa-work-showcase .csa-work-grid{gap:9px}#csa-work-showcase .csa-work-card{min-height:165px;padding:14px}#csa-work-showcase .csa-work-card strong{font-size:14px}#csa-offer-overlay{display:none!important}}',
'@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}'
].join('');
var style=document.createElement('style');style.id='csa-site-engagement-styles-v2';style.textContent=css;document.head.appendChild(style);
}
function ensureEnquiryScript(){
if(window.__csaEnquiryLoaded)return Promise.resolve();
if(window.__csaEnquiryLoading)return window.__csaEnquiryLoading;
window.__csaEnquiryLoading=new Promise(function(resolve){
var s=document.createElement('script');s.src='/assets/js/csa-enquiry.js?v=20261226-global-enquiry';s.async=true;
s.onload=resolve;s.onerror=function(){window.__csaEnquiryLoading=null;resolve();};
document.body.appendChild(s);
});
return window.__csaEnquiryLoading;
}
function createContactControls(){
if(!document.getElementById('csa-floating-wa')){
var wa=document.createElement('a');wa.id='csa-floating-wa';wa.href='https://wa.me/'+phone+'?text='+encodeURIComponent('Hi Creator Support Amravati, I would like to enquire about your services.');wa.target='_blank';wa.rel='noopener noreferrer';wa.setAttribute('aria-label','Chat with Creator Support Amravati on WhatsApp');
wa.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.5 11.7a8.5 8.5 0 0 1-12.6 7.4L3 20l.9-4.7a8.5 8.5 0 1 1 16.6-3.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 8.2c.3-.6.6-.6 1-.6h.4c.2 0 .4.1.5.4l.7 1.7c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .7.5.8 1.2 1.4 2 1.8.3.1.5.1.7-.1l.7-.8c.2-.2.4-.2.6-.1l1.6.8c.3.1.4.3.4.5 0 .3-.2 1-.7 1.4-.5.4-1.1.6-1.8.5-1-.1-2.3-.7-3.5-1.8-1.4-1.3-2.2-2.8-2.4-3.8-.2-.8 0-1.4.4-1.8Z" fill="currentColor"/></svg><span>WhatsApp</span>';
wa.addEventListener('click',function(){track('csa_floating_whatsapp_click',{placement:'floating'});});document.body.appendChild(wa);
}
if(!document.getElementById('csa-quick-enquiry')){
var q=document.createElement('button');q.id='csa-quick-enquiry';q.type='button';q.textContent='Quick Enquiry';q.setAttribute('data-csa-enquiry','');q.addEventListener('click',function(){track('csa_quick_enquiry_open',{placement:'floating'});});document.body.appendChild(q);
}
var dismissed=false;try{dismissed=sessionStorage.getItem('csaOfferBarDismissed')==='1';}catch(_){}
if(!dismissed&&!document.getElementById('csa-sticky-offer')){
var bar=document.createElement('aside');bar.id='csa-sticky-offer';bar.setAttribute('aria-label','Reels Editing offer');
bar.innerHTML='<div class="csa-offer-copy"><span>Special offer</span><strong>Reels Editing from ₹599</strong></div><a href="'+offerUrl+'" target="_blank" rel="noopener noreferrer">Enquire now ↗</a><button type="button" aria-label="Dismiss offer">×</button>';
bar.querySelector('a').addEventListener('click',function(){track('csa_offer_bar_click',{offer:'reels_editing_599'});});
bar.querySelector('button').addEventListener('click',function(){bar.remove();document.body.classList.remove('csa-has-sticky-offer');try{sessionStorage.setItem('csaOfferBarDismissed','1');}catch(_){}track('csa_offer_bar_dismiss',{offer:'reels_editing_599'});});
document.body.appendChild(bar);document.body.classList.add('csa-has-sticky-offer');
}
}
function createOfferPopup(){
if(document.getElementById('csa-offer-overlay'))return;
var overlay=document.createElement('div');overlay.id='csa-offer-overlay';overlay.setAttribute('role','presentation');
overlay.innerHTML='<section id="csa-offer-card" role="dialog" aria-modal="true" aria-labelledby="csa-offer-title" aria-describedby="csa-offer-description"><button id="csa-offer-close" type="button" aria-label="Close offer popup">×</button><span class="eyebrow">Special Reels Editing Offer</span><h2 id="csa-offer-title">Make Your Reels Stand Out!</h2><p id="csa-offer-description">Professional short-form video editing for creators, businesses and brands by Creator Support Amravati.</p><div class="csa-offer-price"><span style="display:block;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#d5deed;margin-bottom:6px">Reels Editing</span><strong>Starting at ₹599</strong></div><ul><li>Instagram Reels</li><li>YouTube Shorts</li><li>Transitions &amp; Effects</li><li>Text, Captions &amp; Music</li></ul><a class="csa-offer-cta" href="'+offerUrl+'" target="_blank" rel="noopener noreferrer">Get Your Reels Edited on WhatsApp <span aria-hidden="true">→</span></a><p class="csa-offer-terms">Starting price; final quote depends on video length and editing requirements. Terms apply.</p></section>';
document.body.appendChild(overlay);
var close=overlay.querySelector('#csa-offer-close'),previouslyFocused=null;
function hide(){overlay.style.display='none';document.body.style.overflow='';if(previouslyFocused&&previouslyFocused.focus)previouslyFocused.focus();}
close.addEventListener('click',hide);overlay.addEventListener('click',function(e){if(e.target===overlay)hide();});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&overlay.style.display==='flex')hide();});
overlay.querySelector('a').addEventListener('click',function(){track('csa_offer_popup_click',{offer:'reels_editing_599'});hide();});
function show(){if(window.innerWidth<=760)return;previouslyFocused=document.activeElement;overlay.style.display='flex';document.body.style.overflow='hidden';close.focus();track('csa_offer_popup_view',{trigger:'page_load_or_exit'});}
var timer=window.setTimeout(show,5000);
document.addEventListener('mouseout',function(e){if(e.clientY<=0){window.clearTimeout(timer);show();}},{passive:true});
}
function addAiEntry(){
if(/\/ai-mode\.html$/i.test(path)||document.getElementById('csa-ai-entry'))return;
var ai=document.createElement('aside');ai.id='csa-ai-entry';ai.innerHTML='<p><strong>Need help choosing a service?</strong><br>Ask CSA AI in Hindi, Hinglish or English.</p><a href="/ai-mode.html">Explore CSA AI Mode ↗</a>';
var footer=document.querySelector('footer');if(footer&&footer.parentNode)footer.parentNode.insertBefore(ai,footer);else document.body.appendChild(ai);
}
function addHomeShowcase(){
if(!isHome)return;
var main=document.querySelector('main')||document.querySelector('#main-content');
if(!main)return;
if(!document.getElementById('csa-work-showcase')){
var work=document.createElement('section');work.id='csa-work-showcase';work.setAttribute('aria-labelledby','csa-work-title');
work.innerHTML='<span class="csa-show-kicker">Selected work · Published projects</span><h2 id="csa-work-title">Real stories. Real creative work.</h2><p class="csa-show-intro">Explore published project samples from Creator Support Amravati. Each link opens the original public project post.</p><div class="csa-work-grid"><a class="csa-work-card" href="https://www.instagram.com/reel/Dfoy153z16U/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 01</span><strong>Avni Enterprises</strong><span>Brand-awareness video · View published reel ↗</span></a><a class="csa-work-card" href="https://www.instagram.com/reel/De8ZplfsZTF/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 02</span><strong>Maths By Ankush Sir</strong><span>Client feedback video · View published reel ↗</span></a><a class="csa-work-card" href="https://www.instagram.com/reel/Ddy9uM7pNgX/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 03</span><strong>YouTube Monetization</strong><span>Customer experience · View published reel ↗</span></a><a class="csa-work-card" href="https://www.instagram.com/reel/DcbNCwBJvs3/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 04</span><strong>Shivansh Collection</strong><span>Customer review video · View published reel ↗</span></a></div><div class="csa-show-foot"><p>Want a similar video for your business or creator brand?</p><a href="/portfolio.html">Explore Full Portfolio ↗</a></div>';
main.appendChild(work);
}
if(!document.getElementById('csa-client-feedback')){
var section=document.createElement('section');section.id='csa-client-feedback';section.setAttribute('aria-labelledby','csa-feedback-title');
section.innerHTML='<span class="csa-show-kicker">Published client feedback</span><h2 id="csa-feedback-title">Hear from project clients.</h2><p class="csa-show-intro">These cards link to publicly published client feedback and customer-experience videos. No ratings or written endorsements are invented.</p><div class="csa-feedback-track" id="csa-feedback-track"><article class="csa-feedback-card"><strong>Maths By Ankush Sir</strong><p>Published client feedback video.</p><a href="https://www.instagram.com/reel/De8ZplfsZTF/" target="_blank" rel="noopener noreferrer">Watch feedback ↗</a></article><article class="csa-feedback-card"><strong>YouTube Monetization</strong><p>Published customer-experience video.</p><a href="https://www.instagram.com/reel/Ddy9uM7pNgX/" target="_blank" rel="noopener noreferrer">Watch experience ↗</a></article><article class="csa-feedback-card"><strong>Shivansh Collection</strong><p>Published customer review video.</p><a href="https://www.instagram.com/reel/DcbNCwBJvs3/" target="_blank" rel="noopener noreferrer">Watch review ↗</a></article></div><div class="csa-slider-controls"><button type="button" data-feedback-dir="-1" aria-label="Previous feedback">‹</button><button type="button" data-feedback-dir="1" aria-label="Next feedback">›</button></div>';
main.appendChild(section);
section.querySelectorAll('[data-feedback-dir]').forEach(function(btn){btn.addEventListener('click',function(){var track=section.querySelector('#csa-feedback-track');track.scrollBy({left:Number(btn.getAttribute('data-feedback-dir'))*300,behavior:'smooth'});});});
}
}
function init(){
addStyle();createContactControls();createOfferPopup();addAiEntry();addHomeShowcase();
ensureEnquiryScript();
document.addEventListener('click',function(e){
var trigger=e.target.closest('[data-csa-enquiry]');
if(!trigger)return;
if(window.__csaEnquiryLoaded)return;
e.preventDefault();
ensureEnquiryScript().then(function(){trigger.click();});
},true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();