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

  // Stamp "last checked" dates and the footer year.
  document.addEventListener('DOMContentLoaded', function () {
    var els = document.querySelectorAll('[data-checked]');
    for (var i = 0; i < els.length; i++) els[i].textContent = T.CHECKED;
    var ef = document.querySelectorAll('[data-elec-effective]');
    for (var j = 0; j < ef.length; j++) ef[j].textContent = T.ELEC.effective;
  });

  window.U = { $: $, dnum: dnum, dstr: dstr, ymd: ymd, today: today, parts: parts, nice: nice, addYears: addYears,
    nt: nt, num: num, esc: esc, load: load, save: save, isSummer: isSummer, tierCharge: tierCharge, bill: bill, countSummer: countSummer };
})();
