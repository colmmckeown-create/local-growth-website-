/*
 * Local Growth — cookie consent
 *
 * - Nothing non-essential runs until the visitor says yes.
 * - Google Analytics (GA4) is loaded only after "Accept all" / analytics switched on.
 * - The choice is stored in this browser (localStorage) so we don't keep asking.
 * - Any element with [data-cookie-settings] re-opens the preferences panel.
 *
 * To switch Google Analytics on: paste your GA4 Measurement ID below (looks like G-XXXXXXXXXX).
 * While it is empty, no analytics script is ever loaded, even if a visitor accepts.
 */
(function () {
  'use strict';

  var GA_MEASUREMENT_ID = '';
  var POLICY_URL = '/privacy.html#cookies';
  var STORAGE_KEY = 'lg_cookie_consent';
  var VERSION = 1;

  /* ---------- storage ---------- */
  var memoryFallback = null;

  function readConsent() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { return memoryFallback; }
    if (!raw) return memoryFallback;
    try {
      var parsed = JSON.parse(raw);
      return parsed && parsed.v === VERSION ? parsed : null;
    } catch (e) { return null; }
  }

  function writeConsent(analytics) {
    var value = { v: VERSION, analytics: !!analytics, ts: new Date().toISOString() };
    memoryFallback = value;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch (e) { /* storage blocked: keep in memory */ }
    return value;
  }

  /* ---------- Google Analytics ---------- */
  var gaLoaded = false;

  function loadAnalytics() {
    if (gaLoaded || !GA_MEASUREMENT_ID) return;
    gaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_MEASUREMENT_ID, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_MEASUREMENT_ID);
    document.head.appendChild(s);
  }

  function clearAnalyticsCookies() {
    var hostParts = location.hostname.split('.');
    var domains = [location.hostname];
    for (var i = 1; i < hostParts.length - 1; i++) { domains.push('.' + hostParts.slice(i).join('.')); }
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (name === '_ga' || name === '_gid' || name.indexOf('_ga_') === 0 || name.indexOf('_gat') === 0) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
        domains.forEach(function (d) {
          document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=' + d;
        });
      }
    });
  }

  function applyConsent(previous, next) {
    if (next.analytics) {
      loadAnalytics();
    } else if (gaLoaded || (previous && previous.analytics)) {
      clearAnalyticsCookies();
      // A loaded analytics script cannot be cleanly unloaded, so refresh without it.
      if (gaLoaded) { window.location.reload(); }
    }
  }

  /* ---------- styles ---------- */
  var CSS = [
    '.lgc-banner,.lgc-modal,.lgc-banner *,.lgc-modal *{box-sizing:border-box}',
    '.lgc-banner{position:fixed;z-index:100;left:16px;right:16px;bottom:16px;max-width:460px;background:#fff;color:#08003F;',
    'border:1px solid #ECD9A8;border-radius:16px;box-shadow:0 20px 40px rgba(8,0,63,.18);padding:22px;font-family:Inter,system-ui,sans-serif;',
    'font-size:14.5px;line-height:1.55;animation:lgc-in .35s ease-out both}',
    '@keyframes lgc-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}',
    '@media (prefers-reduced-motion:reduce){.lgc-banner{animation:none}}',
    '.lgc-banner h2,.lgc-modal h2{font-family:Poppins,system-ui,sans-serif;font-size:17px;font-weight:700;line-height:1.25;margin:0 0 8px;color:#08003F}',
    '.lgc-banner p,.lgc-modal p{margin:0 0 14px;color:#4a4d68}',
    '.lgc-banner a,.lgc-modal a{color:#08003F;font-weight:600;text-underline-offset:2px}',
    '.lgc-actions{display:flex;gap:10px;margin-bottom:12px}',
    '.lgc-btn{flex:1;font:700 14.5px/1 Inter,system-ui,sans-serif;padding:14px 12px;border-radius:10px;border:2px solid #08003F;cursor:pointer;',
    'transition:filter .15s ease,transform .15s ease}',
    '.lgc-btn:hover{filter:brightness(1.08)}',
    '.lgc-btn:focus-visible,.lgc-link:focus-visible,.lgc-close:focus-visible,.lgc-switch input:focus-visible{outline:3px solid #FFC050;outline-offset:2px}',
    '.lgc-btn-reject{background:#FFC050;color:#08003F;border-color:#FFC050}',
    '.lgc-btn-accept{background:#08003F;color:#fff}',
    '.lgc-link{background:none;border:none;padding:4px 0;font:600 13.5px Inter,system-ui,sans-serif;color:#08003F;text-decoration:underline;',
    'text-underline-offset:2px;cursor:pointer}',
    '.lgc-overlay{position:fixed;inset:0;z-index:110;background:rgba(8,0,63,.45);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.lgc-modal{background:#fff;color:#08003F;width:100%;max-width:520px;max-height:calc(100vh - 32px);overflow:auto;border-radius:18px;',
    'padding:26px;box-shadow:0 20px 40px rgba(8,0,63,.25);font-family:Inter,system-ui,sans-serif;font-size:14.5px;line-height:1.55;position:relative}',
    '.lgc-close{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:none;background:#FAF1D5;color:#08003F;',
    'font-size:20px;line-height:1;cursor:pointer}',
    '.lgc-row{display:flex;gap:16px;justify-content:space-between;align-items:flex-start;border-top:1px solid #ECD9A8;padding:16px 0}',
    '.lgc-row h3{font-family:Poppins,system-ui,sans-serif;font-size:15px;font-weight:700;margin:0 0 4px;color:#08003F}',
    '.lgc-row p{margin:0;font-size:13.5px}',
    '.lgc-switch{flex:none;display:flex;align-items:center;gap:8px;font-weight:600;font-size:13px;white-space:nowrap}',
    '.lgc-switch input{width:20px;height:20px;accent-color:#08003F;cursor:pointer}',
    '.lgc-switch input:disabled{cursor:not-allowed}',
    '.lgc-modal-actions{display:flex;gap:10px;margin-top:6px;border-top:1px solid #ECD9A8;padding-top:18px}',
    '@media (max-width:480px){.lgc-banner{left:12px;right:12px;bottom:12px;padding:18px}.lgc-actions{flex-direction:column}}'
  ].join('');

  function injectStyles() {
    if (document.getElementById('lgc-styles')) return;
    var st = document.createElement('style');
    st.id = 'lgc-styles';
    st.appendChild(document.createTextNode(CSS));
    document.head.appendChild(st);
  }

  /* ---------- DOM helpers ---------- */
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { node.appendChild(c); });
    return node;
  }

  /* ---------- banner ---------- */
  var bannerEl = null;

  function removeBanner() {
    if (bannerEl && bannerEl.parentNode) bannerEl.parentNode.removeChild(bannerEl);
    bannerEl = null;
  }

  function decide(analytics) {
    var previous = readConsent();
    var next = writeConsent(analytics);
    removeBanner();
    closePreferences();
    applyConsent(previous, next);
  }

  function showBanner() {
    if (bannerEl) return;
    var policyLink = el('a', { href: POLICY_URL, text: 'Cookie policy' });
    var reject = el('button', { type: 'button', class: 'lgc-btn lgc-btn-reject', text: 'Reject all' });
    var accept = el('button', { type: 'button', class: 'lgc-btn lgc-btn-accept', text: 'Accept all' });
    var manage = el('button', { type: 'button', class: 'lgc-link', text: 'Manage preferences' });

    reject.addEventListener('click', function () { decide(false); });
    accept.addEventListener('click', function () { decide(true); });
    manage.addEventListener('click', function () { openPreferences(manage); });

    var desc = el('p', { id: 'lgc-desc' });
    desc.appendChild(document.createTextNode(
      'This site only uses the cookies it needs to work. We’d also like to use Google Analytics to see which pages are useful, ' +
      'so we can improve it. It stays off unless you say yes. '
    ));
    desc.appendChild(policyLink);
    desc.appendChild(document.createTextNode('.'));

    bannerEl = el('div', {
      class: 'lgc-banner', role: 'dialog', 'aria-modal': 'false',
      'aria-labelledby': 'lgc-title', 'aria-describedby': 'lgc-desc'
    }, [
      el('h2', { id: 'lgc-title', text: 'Your cookies, your call' }),
      desc,
      el('div', { class: 'lgc-actions' }, [reject, accept]),
      manage
    ]);
    document.body.appendChild(bannerEl);
  }

  /* ---------- preferences panel ---------- */
  var overlayEl = null;
  var lastFocus = null;

  function closePreferences() {
    if (!overlayEl) return;
    document.removeEventListener('keydown', onKeydown, true);
    if (overlayEl.parentNode) overlayEl.parentNode.removeChild(overlayEl);
    overlayEl = null;
    if (lastFocus && typeof lastFocus.focus === 'function' && document.body.contains(lastFocus)) lastFocus.focus();
  }

  function onKeydown(e) {
    if (!overlayEl) return;
    if (e.key === 'Escape') { e.preventDefault(); closePreferences(); return; }
    if (e.key !== 'Tab') return;
    var f = overlayEl.querySelectorAll('button:not([disabled]),a[href],input:not([disabled])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function openPreferences(opener) {
    if (overlayEl) return;
    lastFocus = opener || document.activeElement;
    var current = readConsent();

    var necessary = el('input', { type: 'checkbox', role: 'switch', checked: 'checked', disabled: 'disabled', id: 'lgc-necessary', 'aria-label': 'Strictly necessary, always on' });
    var analytics = el('input', { type: 'checkbox', role: 'switch', id: 'lgc-analytics', 'aria-label': 'Analytics cookies' });
    if (current && current.analytics) analytics.checked = true;

    var close = el('button', { type: 'button', class: 'lgc-close', 'aria-label': 'Close', text: '×' });
    var save = el('button', { type: 'button', class: 'lgc-btn lgc-btn-accept', text: 'Save preferences' });
    var rejectAll = el('button', { type: 'button', class: 'lgc-btn lgc-btn-reject', text: 'Reject all' });

    close.addEventListener('click', closePreferences);
    save.addEventListener('click', function () { decide(analytics.checked); });
    rejectAll.addEventListener('click', function () { decide(false); });

    var policy = el('a', { href: POLICY_URL, text: 'Read the full cookie policy' });
    var intro = el('p');
    intro.appendChild(document.createTextNode('Choose which cookies you’re happy with. You can change this at any time from the footer. '));
    intro.appendChild(policy);
    intro.appendChild(document.createTextNode('.'));

    var modal = el('div', { class: 'lgc-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lgc-pref-title' }, [
      close,
      el('h2', { id: 'lgc-pref-title', text: 'Cookie preferences' }),
      intro,
      el('div', { class: 'lgc-row' }, [
        el('div', {}, [
          el('h3', { text: 'Strictly necessary' }),
          el('p', { text: 'Needed for the site to work and to remember your choice here. These can’t be switched off.' })
        ]),
        el('label', { class: 'lgc-switch', for: 'lgc-necessary' }, [necessary, el('span', { text: 'Always on' })])
      ]),
      el('div', { class: 'lgc-row' }, [
        el('div', {}, [
          el('h3', { text: 'Analytics' }),
          el('p', { text: 'Google Analytics tells us how many people visit and which pages they use, so we can improve the site. Off unless you switch it on.' })
        ]),
        el('label', { class: 'lgc-switch', for: 'lgc-analytics' }, [analytics, el('span', { text: 'Allow' })])
      ]),
      el('div', { class: 'lgc-modal-actions' }, [rejectAll, save])
    ]);

    overlayEl = el('div', { class: 'lgc-overlay' }, [modal]);
    overlayEl.addEventListener('mousedown', function (e) { if (e.target === overlayEl) closePreferences(); });
    document.body.appendChild(overlayEl);
    document.addEventListener('keydown', onKeydown, true);
    analytics.focus();
  }

  /* ---------- init ---------- */
  function init() {
    injectStyles();

    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-cookie-settings]') : null;
      if (t) { e.preventDefault(); openPreferences(t); }
    });

    var saved = readConsent();
    if (saved) {
      applyConsent(null, saved);
    } else {
      showBanner();
    }

    window.lgCookieConsent = {
      open: function () { openPreferences(document.activeElement); },
      get: function () { return readConsent(); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
