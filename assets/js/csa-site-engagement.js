(function () {
  'use strict';
  if (window.__csaSiteEngagementReady) return;
  window.__csaSiteEngagementReady = true;

  var phone = '919225515679';
  var offerMessage = 'Hi CSA, I am interested in Reels Editing starting at ₹599.';
  var waUrl = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(offerMessage);
  var isHome = location.pathname === '/' || /\/index\.html$/i.test(location.pathname);
  var style = document.createElement('style');
  style.id = 'csa-site-engagement-styles';
  style.textContent = [
    '#csa-floating-wa{position:relative;right:auto;bottom:auto;z-index:auto;display:flex;width:max-content;max-width:calc(100% - 24px);margin:18px auto 10px;align-items:center;gap:9px;padding:13px 17px;border-radius:999px;background:#128c50;color:#fff;text-decoration:none;font:700 13px/1.2 Inter,Arial,sans-serif;box-shadow:0 8px 28px #0c5f3a40;transition:transform .2s,box-shadow .2s}',
    '#csa-floating-wa:hover{transform:translateY(-2px);box-shadow:0 12px 32px #0c5f3a55}',
    '#csa-floating-wa svg{width:20px;height:20px;flex:none}',
    '#csa-sticky-offer{position:relative;left:auto;right:auto;bottom:auto;z-index:auto;display:flex;width:100%;align-items:center;justify-content:center;gap:16px;padding:11px 54px 11px 18px;background:#111d37;color:#fff;box-shadow:0 6px 24px #101d371a;font:600 13px/1.35 Inter,Arial,sans-serif}',
    '#csa-sticky-offer .csa-offer-copy{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
    '#csa-sticky-offer strong{color:#8df0b5;font-weight:800}',
    '#csa-sticky-offer a{display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;padding:9px 15px;border-radius:999px;background:#8df0b5;color:#10243b;text-decoration:none;font-weight:800}',
    '#csa-sticky-offer button{position:absolute;right:14px;top:50%;transform:translateY(-50%);width:30px;height:30px;border:0;border-radius:50%;background:#ffffff1c;color:#fff;font-size:20px;line-height:1;cursor:pointer}',
    '#csa-ai-entry{width:min(1160px,calc(100% - 36px));margin:16px auto;padding:17px 20px;border:1px solid #dfe6f1;border-radius:16px;background:#f7f8ff;display:flex;align-items:center;justify-content:space-between;gap:14px;color:#17243b;font:600 13px/1.5 Inter,Arial,sans-serif}',
    '#csa-ai-entry p{margin:0;color:#64748b;font-weight:500}',
    '#csa-ai-entry a{display:inline-flex;white-space:nowrap;padding:10px 15px;border-radius:999px;background:#17243b;color:#fff;text-decoration:none;font-weight:800}',
    '@media(max-width:560px){#csa-ai-entry{width:calc(100% - 24px);padding:14px;align-items:flex-start;flex-direction:column}}',
    '#csa-work-showcase{margin:clamp(42px,7vw,84px) auto;padding:clamp(24px,4vw,48px);width:min(1160px,calc(100% - 36px));border:1px solid #e4e9f1;border-radius:24px;background:linear-gradient(145deg,#fff 0%,#f5f7fc 100%);color:#17243b;font-family:Inter,Arial,sans-serif}',
    '#csa-work-showcase .csa-show-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;color:#6755c7}',
    '#csa-work-showcase h2{margin:10px 0;font-size:clamp(25px,4vw,38px);line-height:1.12;letter-spacing:-.04em;color:#15233c}',
    '#csa-work-showcase .csa-show-intro{max-width:680px;color:#64748b;line-height:1.7;font-size:14px;margin:0}',
    '#csa-work-showcase .csa-work-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-top:25px}',
    '#csa-work-showcase .csa-work-card{display:flex;flex-direction:column;min-height:176px;padding:19px;border:1px solid #e4e9f1;border-radius:16px;background:#fff;text-decoration:none;color:#17243b;transition:transform .18s,box-shadow .18s}',
    '#csa-work-showcase .csa-work-card:hover{transform:translateY(-3px);box-shadow:0 12px 28px #17243b12}',
    '#csa-work-showcase .csa-work-card .csa-work-no{font-size:11px;font-weight:900;color:#7665dc;letter-spacing:.12em}',
    '#csa-work-showcase .csa-work-card strong{font-size:16px;line-height:1.35;margin:16px 0 8px}',
    '#csa-work-showcase .csa-work-card span:last-child{font-size:12px;line-height:1.55;color:#718096;margin-top:auto}',
    '#csa-work-showcase .csa-show-foot{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:22px;flex-wrap:wrap}',
    '#csa-work-showcase .csa-show-foot p{margin:0;color:#718096;font-size:12px;line-height:1.6}',
    '#csa-work-showcase .csa-show-foot a{display:inline-flex;padding:11px 16px;border-radius:10px;background:#17243b;color:#fff;text-decoration:none;font-size:13px;font-weight:800}',
    '@media(max-width:850px){#csa-work-showcase .csa-work-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '@media(max-width:560px){#csa-floating-wa{padding:12px 14px}#csa-floating-wa .csa-wa-label{display:inline}#csa-sticky-offer{justify-content:space-between;gap:8px;padding:9px 46px 9px 12px;font-size:11px}#csa-sticky-offer .csa-offer-copy{display:block;max-width:60%}#csa-sticky-offer a{padding:9px 11px;font-size:11px}#csa-work-showcase{width:calc(100% - 24px);padding:22px 16px;border-radius:18px}#csa-work-showcase .csa-work-grid{gap:9px}#csa-work-showcase .csa-work-card{min-height:165px;padding:14px}#csa-work-showcase .csa-work-card strong{font-size:14px}}',
    '@media(prefers-reduced-motion:reduce){#csa-floating-wa,#csa-work-showcase .csa-work-card{transition:none}}'
  ].join('');
  document.head.appendChild(style);

  function track(name, params) {
    if (typeof window.gtag === 'function') window.gtag('event', name, Object.assign({page_path: location.pathname}, params || {}));
  }

  if (!document.getElementById('csa-floating-wa')) {
    var wa = document.createElement('a');
    wa.id = 'csa-floating-wa';
    wa.href = 'https://wa.me/' + phone + '?text=' + encodeURIComponent('Hi Creator Support Amravati, I would like to enquire about your services.');
    wa.target = '_blank';
    wa.rel = 'noopener noreferrer';
    wa.setAttribute('aria-label', 'Chat with Creator Support Amravati on WhatsApp');
    wa.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.5 11.7a8.5 8.5 0 0 1-12.6 7.4L3 20l.9-4.7a8.5 8.5 0 1 1 16.6-3.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 8.2c.3-.6.6-.6 1-.6h.4c.2 0 .4.1.5.4l.7 1.7c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .7.5.8 1.2 1.4 2 1.8.3.1.5.1.7-.1l.7-.8c.2-.2.4-.2.6-.1l1.6.8c.3.1.4.3.4.5 0 .3-.2 1-.7 1.4-.5.4-1.1.6-1.8.5-1-.1-2.3-.7-3.5-1.8-1.4-1.3-2.2-2.8-2.4-3.8-.2-.8 0-1.4.4-1.8Z" fill="currentColor"/></svg><span class="csa-wa-label">WhatsApp</span>';
    wa.addEventListener('click', function(){ track('csa_floating_whatsapp_click', {placement:'floating'}); });
    document.body.appendChild(wa);
  }

  var dismissed = false;
  try { dismissed = sessionStorage.getItem('csaOfferBarDismissed') === '1'; } catch (_) {}
  if (!dismissed && !document.getElementById('csa-sticky-offer')) {
    var bar = document.createElement('aside');
    bar.id = 'csa-sticky-offer';
    bar.setAttribute('aria-label', 'Reels Editing offer');
    bar.innerHTML = '<div class="csa-offer-copy"><span>Special offer</span><strong>Reels Editing from ₹599</strong></div><a href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Enquire now ↗</a><button type="button" aria-label="Dismiss offer">×</button>';
    bar.querySelector('a').addEventListener('click', function(){ track('csa_offer_bar_click', {offer:'reels_editing_599'}); });
    bar.querySelector('button').addEventListener('click', function(){
      bar.remove();
      try { sessionStorage.setItem('csaOfferBarDismissed', '1'); } catch (_) {}
      track('csa_offer_bar_dismiss', {offer:'reels_editing_599'});
    });
    document.body.appendChild(bar);
  }

  if (!/\/ai-mode\.html$/i.test(location.pathname) && !document.getElementById('csa-ai-entry')) {
    var aiEntry = document.createElement('aside');
    aiEntry.id = 'csa-ai-entry';
    aiEntry.innerHTML = '<p><strong>Need help choosing a service?</strong><br>Ask CSA AI in Hindi, Hinglish or English.</p><a href="/ai-mode.html">Explore CSA AI Mode ↗</a>';
    document.body.appendChild(aiEntry);
  }

  if (isHome && !document.getElementById('csa-work-showcase')) {
    var main = document.querySelector('main');
    if (main) {
      var section = document.createElement('section');
      section.id = 'csa-work-showcase';
      section.setAttribute('aria-labelledby', 'csa-work-title');
      section.innerHTML = '<span class="csa-show-kicker">Selected work · Real projects</span><h2 id="csa-work-title">Real stories. Real creative work.</h2><p class="csa-show-intro">Explore published project samples from Creator Support Amravati. These are real project links—not simulated before-and-after results.</p><div class="csa-work-grid"><a class="csa-work-card" href="https://www.instagram.com/reel/Dfoy153z16U/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 01</span><strong>Avni Enterprises</strong><span>Brand-awareness video · View published reel ↗</span></a><a class="csa-work-card" href="https://www.instagram.com/reel/De8ZplfsZTF/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 02</span><strong>Maths By Ankush Sir</strong><span>Client feedback video · View published reel ↗</span></a><a class="csa-work-card" href="https://www.instagram.com/reel/Ddy9uM7pNgX/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 03</span><strong>YouTube Monetization</strong><span>Customer experience · View published reel ↗</span></a><a class="csa-work-card" href="https://www.instagram.com/reel/DcbNCwBJvs3/" target="_blank" rel="noopener noreferrer"><span class="csa-work-no">PROJECT 04</span><strong>Shivansh Collection</strong><span>Customer review video · View published reel ↗</span></a></div><div class="csa-show-foot"><p>Want a similar video for your business or creator brand?</p><a href="/portfolio.html">Explore Full Portfolio ↗</a></div>';
      var footer = document.querySelector('footer');
      if (footer && footer.parentNode === main.parentNode) main.parentNode.insertBefore(section, footer);
      else main.appendChild(section);
    }
  }
})();