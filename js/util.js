/* ============================================================
   DiversiFi Calculator · util — formatters + tiny DOM helpers
   Global namespace: DFI.util
   ============================================================ */
window.DFI = window.DFI || {};

DFI.util = (function () {
  const $ = (id) => document.getElementById(id);

  const money = (v) => {
    if (v == null || isNaN(v)) return '—';
    const abs = Math.abs(v), sign = v < 0 ? '-' : '';
    if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e8 ? 0 : abs >= 1e7 ? 1 : 2)}M`;
    if (abs >= 1e3) return `${sign}$${Math.round(abs / 1e3)}K`;
    return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
  };
  const fullMoney = (v) => {
    if (v == null || isNaN(v)) return '—';
    const sign = v < 0 ? '-' : '';
    return `${sign}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
  };
  const signedMoney = (v) => (v >= 0 ? '+' : '') + money(v);
  const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
  const pctRaw = (v, d = 1) => `${v.toFixed(d)}%`;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const num = (v) => Number(String(v ?? '').replace(/[^0-9.\-]/g, '')) || 0;
  const uid = () => 'id' + Math.random().toString(36).slice(2, 10);
  const yearsFmt = (y) => {
    if (!isFinite(y)) return 'N/A';
    if (y <= 0) return 'Already there';
    if (y < 1) return '<1 year';
    return `${y.toFixed(1)} yrs`;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Advisor-only "what to say" box — hidden automatically in Present mode
  // by the existing .advisor-only rule. Renders nothing if there's nothing to say.
  const talkTrack = (bullets) => {
    const list = bullets.filter(Boolean);
    if (!list.length) return '';
    return `<div class="talktrack advisor-only"><div class="tt-lab">🗣 Talk track <span class="tt-note">— hidden from the client in Present mode</span></div>
      <ul>${list.map((b) => `<li>${b}</li>`).join('')}</ul></div>`;
  };
  const deepClone = (o) => JSON.parse(JSON.stringify(o));
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);

  // Debounce for input → recalc wiring
  const debounce = (fn, ms = 60) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  };

  return { $, money, fullMoney, signedMoney, pct, pctRaw, clamp, num, uid, yearsFmt, esc, deepClone, sum, debounce, talkTrack };
})();
