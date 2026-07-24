/* ============================================================
   Strategy · Charitable Remainder Unitrust (term of years).

   Deduction: computed §7520-style — the PV of charity's
   remainder for a term CRUT ≈ contribution × (1 − payout)^term
   (annual end-of-year payout approximation). Must pass the 10%
   remainder test (§664(d)(2)(D)); the panel warns if it fails.
   Released against the 30%-of-AGI cap with carryforward (engine).

   Payout taxation: 4-tier WIFO, simplified to three tracked
   tiers — trust ordinary income (yield) first, then capital
   gains (contributed embedded gain + realized growth), then
   tax-free corpus. The trust sells diversified at inception
   with no tax; growth accrues to the gain tier.
   ============================================================ */
window.DFI = window.DFI || {};
DFI.strategies = DFI.strategies || {};

DFI.strategies.crt = (function () {
  const U = DFI.util;

  function remainderFactor(payoutRate, termYears) {
    return Math.pow(1 - payoutRate, termYears);
  }

  function init(S, acct) {
    const c = S.strategies.crt;
    // Highest-gain positions first — maximizes avoided gain.
    const r = DFI.projection.takeConcentrated(acct, c.contribution, 'highGainFirst');
    acct.crtTrust.value += r.taken;
    const factor = remainderFactor(c.payoutRate / 100, c.termYears);
    return {
      contributed: r.taken,
      basisIn: r.basisTaken,
      avoidedGain: Math.max(r.taken - r.basisTaken, 0),
      factor,
      passes10pct: factor >= 0.10,
      deduction: r.taken * factor,
      // WIFO tiers: ordinary income is distributed first, then gains, then corpus.
      tiers: { ordinary: 0, capgain: Math.max(r.taken - r.basisTaken, 0), corpus: r.basisTaken },
      payoutsToDate: 0, ordinaryToDate: 0, capgainToDate: 0, corpusToDate: 0,
      toCharity: 0,
    };
  }

  function applyYear(ctx, yr, acct, S) {
    const c = S.strategies.crt;
    if (yr.index === 1) yr.deductionAdded += ctx.deduction;  // AGI cap + carryforward applied by engine
    if (acct.crtTrust.value <= 0) return;

    // Trust growth (module-owned so the tiers stay consistent): yield
    // accrues to the ordinary tier, price growth to the gain tier.
    const total = (yr.mcReturns ? yr.mcReturns.brokerage : c.returnRate) / 100;
    const yieldRate = Math.min(c.yieldPct / 100, Math.max(total, 0));
    const income = acct.crtTrust.value * yieldRate;
    const growth = acct.crtTrust.value * (total - yieldRate);
    acct.crtTrust.value *= 1 + total;
    ctx.tiers.ordinary += income;
    ctx.tiers.capgain = Math.max(0, ctx.tiers.capgain + growth);  // down years eat the gain tier

    if (yr.index >= 1) {
      let payout = acct.crtTrust.value * (c.payoutRate / 100);
      acct.crtTrust.value -= payout;
      ctx.payoutsToDate += payout;
      const ord = Math.min(payout, ctx.tiers.ordinary);
      ctx.tiers.ordinary -= ord; payout -= ord;
      const gain = Math.min(payout, ctx.tiers.capgain);
      ctx.tiers.capgain -= gain; payout -= gain;
      const corpus = payout;                       // whatever's left is tax-free corpus
      ctx.tiers.corpus = Math.max(0, ctx.tiers.corpus - corpus);
      yr.crtOrdinary += ord; yr.crtPayout += gain; yr.crtCorpus += corpus;
      ctx.ordinaryToDate += ord; ctx.capgainToDate += gain; ctx.corpusToDate += corpus;
    }

    if (yr.index === c.termYears && acct.crtTrust.value > 0) {
      ctx.toCharity = acct.crtTrust.value;
      acct.charity.value += acct.crtTrust.value;
      acct.crtTrust.value = 0;
    }
  }

  function detail(ctx, S) {
    const c = S.strategies.crt;
    const taxAvoided = DFI.tax.ltcgTax(ctx.avoidedGain, S.profile.w2Income, S.profile.filingStatus).total;
    return { ...ctx, payoutRate: c.payoutRate / 100, termYears: c.termYears, yieldPct: c.yieldPct, taxAvoided };
  }

  function summary(ctx) {
    return {
      label: 'Charitable Remainder Trust',
      headline: `${U.money(ctx.contributed)} contributed · ${U.money(ctx.deduction)} deduction · ${U.money(ctx.payoutsToDate)} income to date`,
    };
  }

  return { id: 'crt', label: 'Charitable Remainder Trust', color: 'var(--green)', remainderFactor, init, applyYear, detail, summary };
})();
