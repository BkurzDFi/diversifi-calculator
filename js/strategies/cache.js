/* ============================================================
   Strategy · Cache tax exchange fund.
   Contribute appreciated concentrated stock in-kind (no tax
   event), receive a diversified basket with CARRYOVER basis.
   7-year lockup; gain is deferred, diversification is immediate.
   Exit assumption: hold to step-up (gain never taxed) or sell
   after the horizon (LTCG due then).
   ============================================================ */
window.DFI = window.DFI || {};
DFI.strategies = DFI.strategies || {};

DFI.strategies.cache = (function () {
  const U = DFI.util;

  function init(S, acct) {
    const c = S.strategies.cache;
    // Contribute highest-gain positions first — maximizes deferred gain.
    const r = DFI.projection.takeConcentrated(acct, c.contribution, 'highGainFirst');
    acct.cacheFund.value += r.taken;
    acct.cacheFund.basis += r.basisTaken;
    acct.cacheFund.lockedUntil = S.assumptions.startYear + c.lockupYears;
    return {
      contributed: r.taken,
      basisIn: r.basisTaken,
      deferredGain: Math.max(r.taken - r.basisTaken, 0),
      lockupEnds: S.assumptions.startYear + c.lockupYears,
    };
  }

  // Growth and fee drag are applied by the engine's growth step;
  // nothing to do year-by-year.
  function applyYear() {}

  function detail(ctx, S) {
    const c = S.strategies.cache;
    const status = S.profile.filingStatus;
    const taxIfSoldToday = DFI.tax.ltcgTax(ctx.deferredGain, S.profile.w2Income, status).total;
    return { ...ctx, feeRate: c.feeRate / 100, exit: c.exit, taxIfSoldToday };
  }

  function summary(ctx) {
    return {
      label: 'Cache Exchange Fund',
      headline: `${U.money(ctx.contributed)} diversified immediately · ${U.money(ctx.deferredGain)} gain deferred`,
    };
  }

  return { id: 'cache', label: 'Cache Exchange Fund', color: 'var(--cyan)', init, applyYear, detail, summary };
})();
