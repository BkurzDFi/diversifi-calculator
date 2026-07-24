/* ============================================================
   Strategy · Roth conversion ladder.
   Each year, convert pre-tax retirement dollars up to the top
   of a chosen federal bracket (income permitting), paying
   ordinary tax now from taxable assets in exchange for
   tax-free growth and no IRD haircut for heirs. With W-2
   income filling the brackets, conversions naturally wait
   until retirement.
   ============================================================ */
window.DFI = window.DFI || {};
DFI.strategies = DFI.strategies || {};

DFI.strategies.roth = (function () {
  const U = DFI.util, T = DFI.tax;

  function init(S) {
    return { convertedToDate: 0, taxPaidToDate: 0, ladder: [] };
  }

  function applyYear(ctx, yr, acct, S) {
    const r = S.strategies.roth;
    const status = S.profile.filingStatus;
    if (acct.pretax.value <= 0) return;

    const ceilTaxable = T.fedBracketCeiling(r.bracketCeiling / 100, status);
    if (!isFinite(ceilTaxable)) return;
    const currentGross = yr.w2 + yr.otherIncome + yr.conversionIncome;
    const room = ceilTaxable + T.FED_STD[status] - currentGross;
    const conv = U.clamp(Math.min(room, r.maxAnnual, acct.pretax.value), 0, Infinity);
    if (conv <= 0) return;

    const stack = T.ordinaryStack(currentGross, conv, status);
    acct.pretax.value -= conv;
    acct.roth.value += conv;
    yr.conversionIncome += conv;
    ctx.convertedToDate += conv;
    ctx.taxPaidToDate += stack.total;
    ctx.ladder.push({ year: yr.year, amount: conv, tax: stack.total, rate: stack.rate });
  }

  function detail(ctx, S) {
    return { ...ctx, heirRate: S.strategies.roth.heirOrdinaryRate / 100 };
  }

  function summary(ctx) {
    return {
      label: 'Roth Conversions',
      headline: `${U.money(ctx.convertedToDate)} converted across ${ctx.ladder.length} years`,
    };
  }

  return { id: 'roth', label: 'Roth Conversions', color: 'var(--teal)', init, applyYear, detail, summary };
})();
