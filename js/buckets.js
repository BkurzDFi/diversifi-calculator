/* ============================================================
   DiversiFi Calculator · buckets — carve total resources into
   FP Goals / Retirement Income / Buffer / Generational Wealth.
   Sizing mirrors the planning spreadsheet:
     FP Goals     = sum of upcoming cash-flow needs (total $)
     Retirement   = annual spending / safe distribution rate
     Buffer       = bufferPct × retirement bucket
     Generational = residual
   Global namespace: DFI.buckets
   ============================================================ */
window.DFI = window.DFI || {};

DFI.buckets = (function () {
  const U = DFI.util;

  // totalAssets: portfolio to carve. spendingAnnual: retirement-era spending.
  // cashFlows: remaining (not yet paid) needs, each {amount, startYear, endYear}.
  function compute(totalAssets, spendingAnnual, cashFlows, cfg, asOfYear) {
    const safeRate = cfg.safeRate / 100;
    const bufferPct = cfg.bufferPct / 100;

    // Remaining need dollars from asOfYear forward (each row is annual over its window).
    const fpGoals = U.sum(cashFlows, (f) => {
      const years = Math.max(0, Math.min(f.endYear, 9999) - Math.max(f.startYear, asOfYear) + 1);
      return f.startYear === f.endYear && f.startYear >= asOfYear ? f.amount
        : f.amount * years;
    });

    const retirement = safeRate > 0 ? spendingAnnual / safeRate : 0;
    const buffer = retirement * bufferPct;

    let remaining = totalAssets;
    const fp = Math.min(fpGoals, remaining); remaining -= fp;
    const ret = Math.min(retirement, remaining); remaining -= ret;
    const buf = Math.min(buffer, remaining); remaining -= buf;
    const gen = Math.max(0, remaining);

    return {
      fpGoals: { target: fpGoals, funded: fp },
      retirement: { target: retirement, funded: ret, safeRate },
      buffer: { target: buffer, funded: buf, bufferPct },
      generational: { funded: gen },
      total: totalAssets,
      shortfall: Math.max(0, fpGoals + retirement + buffer - totalAssets),
    };
  }

  return { compute };
})();
