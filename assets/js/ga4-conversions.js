/* Creator Support Amravati — GA4 interaction tracking
 * Requires the existing GA4 gtag config (G-FE2SEB8NPH) to load first.
 * Events are descriptive; mark only verified business outcomes as key events in GA4.
 */
(function () {
  'use strict';
  if (window.__csaGa4EventsReady) return;
  window.__csaGa4EventsReady = true;
  function send(name, params) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, Object.assign({
        page_path: location.pathname,
        page_title: document.title
      }, params || {}));
    }
  }
  function clean(value) {
    return String(value || '').trim().split(' ').filter(Boolean).join(' ').slice(0, 120);
  }
  document.addEventListener('click', function (event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    var href = (link.getAttribute('href') || '').trim();
    var label = clean(link.innerText || link.getAttribute('aria-label') || link.title || href);
    if (/^tel:/i.test(href)) {
      send('phone_call', {link_url: href, link_text: label});
    } else if (/^mailto:/i.test(href)) {
      send('email_click', {link_url: href, link_text: label});
    } else if (/wa\.me|whatsapp\.com/i.test(href)) {
      send('click_whatsapp', {link_url: href, link_text: label});
    } else if (/forms\.gle|docs\.google\.com\/forms/i.test(href)) {
      send('booking_form_open', {link_url: href, link_text: label});
    } else if (/payment\.html/i.test(href)) {
      send('payment_page_click', {link_url: href, link_text: label});
    } else if (/booking\.html/i.test(href)) {
      send('booking_page_click', {link_url: href, link_text: label});
    }
  }, true);
  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || form.tagName !== 'FORM') return;
    var formName = clean(form.getAttribute('name') || form.id || form.getAttribute('action') || 'unnamed_form');
    send('form_submit', {form_id: clean(form.id), form_name: formName});
    if (/payment/i.test(location.pathname)) {
      send('payment_start', {form_name: formName});
    }
  }, true);
  window.csaTrackEvent = send;
})();