// Shared helpers: dates as whole-day numbers (UTC), money formatting, saved inputs, bill maths.
(function () {
  var DAY = 86400000;
  var T = window.TW;

  function $(id) { return document.getElementById(id); }
  function dnum(s) { // 'YYYY-MM-DD' -> day number, or null
    if (!s) return null;
    var p = s.split('-');
    if (p.length !== 3) return null;
    var t = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return isNaN(t) ? null : Math.round(t / DAY);
  }
  function dstr(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
  function ymd(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / DAY); }
  function today() { var d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
  function parts(n) { var d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function nice(n) { var p = parts(n); return p.d + ' ' + MON[p.m - 1] + ' ' + p.y; }
  function addYears(n, k) { // same calendar date k years later (29 Feb -> 28 Feb)
    var p = parts(n), y = p.y + k;
    var last = new Date(Date.UTC(y, p.m, 0)).getUTCDate();
    return ymd(y, p.m, Math.min(p.d, last));
  }
  function nt(x, dp) {
    return 'NT$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
  }
  function num(x, dp) { return Number(x).toLocaleString('en-US', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 }); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function load(key, fallback) {
    try { var v = localStorage.getItem('tw-' + key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function save(key, val) { try { localStorage.setItem('tw-' + key, JSON.stringify(val)); } catch (e) {} }

  // Is this day inside Taipower's summer months?
  function isSummer(n) {
    var p = parts(n), E = T.ELEC;
    var a = p.m * 100 + p.d;
    return a >= E.summerStart[0] * 100 + E.summerStart[1] && a <= E.summerEnd[0] * 100 + E.summerEnd[1];
  }
  // Energy charge for kWh at one season's rates. months = 1 or 2 (tier limits scale with it).
  function tierCharge(kwh, months, season) {
    var rows = [], prev = 0, total = 0;
    T.ELEC.tiers.forEach(function (t) {
      var top = t.upTo * months;
      var used = Math.max(0, Math.min(kwh, top) - prev);
      var rate = t[season];
      if (used > 0) rows.push({ from: prev, to: top, kwh: used, rate: rate, cost: used * rate });
      total += used * rate;
      prev = top;
    });
    return { rows: rows, total: total };
  }
  // Full estimate. summerDays/totalDays split the bill between the two rate tables by days.
  function bill(kwh, months, summerDays, totalDays) {
    var share = totalDays > 0 ? summerDays / totalDays : 0;
    var s = tierCharge(kwh, months, 'summer'), n = tierCharge(kwh, months, 'nonSummer');
    var total = s.total * share + n.total * (1 - share);
    return { summer: s, nonSummer: n, share: share, total: total, avg: kwh > 0 ? total / kwh : 0 };
  }
  function countSummer(a, b) { var c = 0; for (var i = a; i <= b; i++) if (isSummer(i)) c++; return c; }

  // ---- Links that open a result (window.TTLink) ------------------------------------------
  // TTLink.read()     -> the address's parameters as a plain object of strings. It reads both
  //                      ?kwh=350&months=2 and #kwh=350&months=2. If a name is in both, # wins.
  // TTLink.write(obj) -> puts obj's values in the address without reloading the page, so the
  //                      address always opens this same result. Empty values are dropped.
  // TTLink.url()      -> the full link for the values last written (what "Copy link" copies).
  // TTLink.parse(str) -> the parameters in any address or href, as read() gives them.
  //
  // Where write() puts the values: after the # sign. Browsers do not send that part of an
  // address to any server, and the Google tag on these pages leaves it out of the page address
  // it reports (checked in the tag's code, 12 Dec 2026). So what a visitor types stays on the
  // visitor's device, as the home page promises. Links written with ? open the same result.
  // To write after ? instead, set HASH to false, and then reword the privacy lines on the site,
  // because typed values would then reach Google Analytics as part of the page address.
  var HASH = true;
  // Campaign and click tags stay in the address untouched; they are not calculator inputs.
  var KEEP = /^(utm_|gad_|gclid$|gclsrc$|dclid$|gbraid$|wbraid$|fbclid$|msclkid$|srsltid$|_gl$)/;
  var lastState = null; // what write() was last given, as clean strings

  function dec(s) { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } }
  function parseInto(str, into) {
    str.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('='), k = dec(i < 0 ? kv : kv.slice(0, i));
      if (k) into[k] = dec(i < 0 ? '' : kv.slice(i + 1));
    });
    return into;
  }
  // Keep the link readable: spaces as +, and : and , left as they are (both are legal there).
  function enc(v) { return encodeURIComponent(v).replace(/%20/g, '+').replace(/%3A/gi, ':').replace(/%2C/gi, ','); }
  function clean(obj) { // drop empty values, turn the rest into strings
    var out = {};
    Object.keys(obj || {}).forEach(function (k) {
      var v = obj[k];
      if (v === null || v === undefined || v === '' || (typeof v === 'number' && isNaN(v))) return;
      out[k] = String(v);
    });
    return out;
  }
  function build(state) { return Object.keys(state).map(function (k) { return enc(k) + '=' + enc(state[k]); }).join('&'); }
  function hashParams() { var h = String(location.hash || '').replace(/^#/, ''); return h.indexOf('=') > 0 ? h : ''; } // "#faq" is an ordinary anchor
  function linkRead() {
    var o = {};
    try { parseInto(String(location.search || '').replace(/^\?/, ''), o); parseInto(hashParams(), o); } catch (e) {}
    return o;
  }
  function inAddress() { // the calculator inputs now in the address (campaign tags left out)
    var o = linkRead(), r = {};
    Object.keys(o).forEach(function (k) { if (!KEEP.test(k) && o[k] !== '') r[k] = o[k]; });
    return r;
  }
  function sameState(a, b) {
    var ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every(function (k, i) { return k === kb[i] && a[k] === b[k]; });
  }
  function pathFor(state) { // path + parameters for these values
    var qs = build(state), kept = [];
    String(location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) { if (kv && KEEP.test(kv.split('=')[0])) kept.push(kv); });
    if (HASH) return location.pathname + (kept.length ? '?' + kept.join('&') : '') + (qs ? '#' + qs : '');
    if (qs) kept.push(qs);
    return location.pathname + (kept.length ? '?' + kept.join('&') : '') + (hashParams() ? '' : String(location.hash || ''));
  }
  function linkWrite(obj) {
    lastState = clean(obj);
    if (sameState(lastState, inAddress())) return; // the address already opens this result
    try {
      // The browser's own replaceState, not a copy wrapped by another script: changing the
      // address of the same page is not a new page view and should not be counted as one.
      var rs = (window.History && History.prototype.replaceState) || history.replaceState;
      rs.call(history, history.state, '', pathFor(lastState));
    } catch (e) {} // file:// pages and very old browsers: the link from url() still works
  }
  function linkUrl() {
    if (!lastState || sameState(lastState, inAddress())) return location.href;
    return location.protocol + '//' + location.host + pathFor(lastState);
  }
  // The parameters in any address or link text: parse('#kwh=350&months=2') -> { kwh: '350', months: '2' }.
  function linkParse(str) {
    var o = {}, s = String(str || ''), parts = /[?#]/.test(s) ? s.split(/[?#]/).slice(1) : [s];
    try { parts.forEach(function (p) { if (p.indexOf('=') > 0) parseInto(p, o); }); } catch (e) {}
    return o;
  }
  window.TTLink = { read: linkRead, write: linkWrite, url: linkUrl, parse: linkParse };

  // Someone on the page opens another "#kwh=..." link to the same page: load those values.
  if (window.addEventListener) window.addEventListener('hashchange', function () {
    if (!hashParams()) return;
    if (lastState && sameState(lastState, inAddress())) return;
    location.reload();
  });

  // A short message for screen readers (role=status), also used for "Link copied".
  function announce(msg) {
    var s = $('tt-status');
    if (!s) {
      s = document.createElement('div'); s.id = 'tt-status'; s.setAttribute('role', 'status'); s.setAttribute('aria-live', 'polite');
      s.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
      document.body.appendChild(s);
    }
    s.textContent = '';
    setTimeout(function () { s.textContent = msg; }, 60);
  }
  function copyText(text, done) {
    function old() { // browsers without the clipboard API, or a page not served over https
      var ok = false, ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
      document.body.appendChild(ta); ta.focus(); ta.select();
      try { ta.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); done(ok);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(function () { done(true); }, old); return; }
    } catch (e) {}
    old();
  }
  function flash(btn, msg) { // swap a button's label for two seconds
    if (btn._ttLabel === undefined) btn._ttLabel = btn.innerHTML;
    if (!btn.style.minWidth) btn.style.minWidth = btn.offsetWidth + 'px';
    btn.textContent = msg; btn.setAttribute('data-copied', '');
    clearTimeout(btn._ttTimer);
    btn._ttTimer = setTimeout(function () { btn.innerHTML = btn._ttLabel; btn.removeAttribute('data-copied'); }, 2000);
    announce(msg);
  }
  // Every <button data-copy-link> copies the link to the result on screen. One listener on the
  // document, so buttons that a page adds later work too.
  document.addEventListener('click', function (e) {
    var t = e.target, btn = t && t.closest ? t.closest('[data-copy-link]') : null;
    if (!btn) return;
    var url = linkUrl();
    copyText(url, function (ok) {
      if (ok) flash(btn, 'Link copied');
      else window.prompt('Copy this link:', url);
    });
  });

  // Figures in the fine print: <span data-fig="name">value</span>. A page hands over the values it
  // worked out from data.js. A span whose text no longer matches is corrected for the visitor, and
  // its name goes to the console so the HTML (and the copy in the JSON-LD) can be brought up to date.
  function figs(map) {
    var els = document.querySelectorAll('[data-fig]'), stale = [];
    for (var i = 0; i < els.length; i++) {
      var k = els[i].getAttribute('data-fig'), v = map[k];
      if (typeof v !== 'string' || /NaN|undefined/.test(v) || els[i].textContent === v) continue;
      stale.push(k + ': "' + els[i].textContent + '" should be "' + v + '"');
      els[i].textContent = v;
    }
    if (stale.length && window.console) console.warn('Figures in the page text are out of date. Update the HTML and the JSON-LD:\n' + stale.join('\n'));
    return stale;
  }

  // Stamp "last checked" dates and the footer year.
  document.addEventListener('DOMContentLoaded', function () {
    var els = document.querySelectorAll('[data-checked]');
    for (var i = 0; i < els.length; i++) els[i].textContent = T.CHECKED;
    var ef = document.querySelectorAll('[data-elec-effective]');
    for (var j = 0; j < ef.length; j++) ef[j].textContent = T.ELEC.effective;
    // On a phone the masthead's tool list is one sliding row: bring the current page's entry into view.
    var nav = document.querySelector ? document.querySelector('.bar nav') : null, on = nav && nav.querySelector('a.on');
    if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.offsetLeft - nav.offsetLeft - 14);
  });

  window.U = { $: $, dnum: dnum, dstr: dstr, ymd: ymd, today: today, parts: parts, nice: nice, addYears: addYears,
    nt: nt, num: num, esc: esc, load: load, save: save, isSummer: isSummer, tierCharge: tierCharge, bill: bill, countSummer: countSummer,
    announce: announce, copyText: copyText, flash: flash, figs: figs };
})();
