/* ============================================================
   DiversiFi Calculator · tax — 2026 federal + California engine
   Lifted from rsu-settlement-visualizer (fed brackets, stacking
   pattern) and extended with CA brackets, LTCG stacking, NIIT,
   and capital-loss netting with carryforward.
   Global namespace: DFI.tax
   ============================================================ */
window.DFI = window.DFI || {};

DFI.tax = (function () {

  /* ---- 2026 federal ordinary brackets (taxable income, after std deduction) ---- */
  const FED_BRK = {
    single: [[0, .10], [12400, .12], [50400, .22], [105700, .24], [201775, .32], [256225, .35], [640600, .37]],
    mfj:    [[0, .10], [24800, .12], [100800, .22], [211400, .24], [403550, .32], [512450, .35], [768700, .37]],
  };
  const FED_STD = { single: 16100, mfj: 32200 };

  /* ---- 2026 California ordinary brackets (from client planning spreadsheet) ---- */
  const CA_BRK = {
    single: [[0, .01], [11079, .02], [26264, .04], [41452, .06], [57542, .08], [72724, .093], [371479, .103], [445771, .113], [742953, .123]],
    mfj:    [[0, .01], [22158, .02], [52528, .04], [82904, .06], [115084, .08], [145448, .093], [742958, .103], [891542, .113], [1485906, .123]],
  };
  const CA_STD = { single: 5540, mfj: 11080 };  // approx 2026 CA standard deduction

  /* ---- 2026 federal long-term capital gains brackets (stack on ordinary taxable) ---- */
  const LTCG_BRK = {
    single: [[0, 0], [49350, .15], [545500, .20]],
    mfj:    [[0, 0], [98700, .15], [613700, .20]],
  };

  const NIIT = 0.038;
  const NIIT_MAGI = { single: 200000, mfj: 250000 };

  function bracketTax(brk, taxable) {
    if (taxable <= 0) return 0;
    let tax = 0;
    for (let i = 0; i < brk.length; i++) {
      const lo = brk[i][0], hi = i + 1 < brk.length ? brk[i + 1][0] : Infinity, rate = brk[i][1];
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * rate; else break;
    }
    return tax;
  }
  function bracketTopRate(brk, income) {
    let r = brk[0][1];
    for (let i = 0; i < brk.length; i++) if (income > brk[i][0]) r = brk[i][1];
    return r;
  }

  const fedTax = (taxable, status) => bracketTax(FED_BRK[status], taxable);
  const caTax  = (taxable, status) => bracketTax(CA_BRK[status], taxable);
  const fedTopRate = (taxable, status) => bracketTopRate(FED_BRK[status], taxable);
  const caTopRate  = (taxable, status) => bracketTopRate(CA_BRK[status], taxable);

  // Top of a federal bracket (by rate, e.g. 0.24) in TAXABLE income terms.
  function fedBracketCeiling(rate, status) {
    const b = FED_BRK[status];
    for (let i = 0; i < b.length; i++) {
      if (b[i][1] === rate) return i + 1 < b.length ? b[i + 1][0] : Infinity;
    }
    return Infinity;
  }

  // Marginal fed+CA tax on `addl` stacked on top of `base` gross ordinary income.
  function ordinaryStack(base, addl, status) {
    const fedBase = Math.max(0, base - FED_STD[status]);
    const fedWith = Math.max(0, base + addl - FED_STD[status]);
    const caBase  = Math.max(0, base - CA_STD[status]);
    const caWith  = Math.max(0, base + addl - CA_STD[status]);
    const fed = fedTax(fedWith, status) - fedTax(fedBase, status);
    const ca  = caTax(caWith, status) - caTax(caBase, status);
    return { fed, ca, total: fed + ca, rate: addl > 0 ? (fed + ca) / addl : 0 };
  }

  // Federal LTCG tax: LTCG brackets fill up starting where ordinary taxable ends.
  function fedLtcgTax(gains, ordinaryTaxable, status) {
    if (gains <= 0) return 0;
    const b = LTCG_BRK[status];
    let tax = 0;
    for (let i = 0; i < b.length; i++) {
      const lo = b[i][0], hi = i + 1 < b.length ? b[i + 1][0] : Infinity, rate = b[i][1];
      const segLo = Math.max(lo, ordinaryTaxable);
      const segHi = Math.min(hi, ordinaryTaxable + gains);
      if (segHi > segLo) tax += (segHi - segLo) * rate;
    }
    return tax;
  }

  // NIIT on net investment income, limited by MAGI over the threshold.
  function niitTax(investmentIncome, magi, status) {
    if (investmentIncome <= 0) return 0;
    const over = Math.max(0, magi - NIIT_MAGI[status]);
    return NIIT * Math.min(investmentIncome, over);
  }

  // Full LTCG bill (fed stack + NIIT + CA ordinary treatment of gains).
  function ltcgTax(gains, ordinaryGross, status) {
    if (gains <= 0) return { fed: 0, niit: 0, ca: 0, total: 0, rate: 0 };
    const fedOrdTaxable = Math.max(0, ordinaryGross - FED_STD[status]);
    const fed = fedLtcgTax(gains, fedOrdTaxable, status);
    const niit = niitTax(gains, ordinaryGross + gains, status);
    // CA taxes capital gains as ordinary income, stacked on ordinary.
    const caBase = Math.max(0, ordinaryGross - CA_STD[status]);
    const ca = caTax(caBase + gains, status) - caTax(caBase, status);
    const total = fed + niit + ca;
    return { fed, niit, ca, total, rate: total / gains };
  }

  // Combined top marginal LTCG rate at high income (for quick estimates).
  function topLtcgRate(status) {
    return 0.20 + NIIT + CA_BRK[status][CA_BRK[status].length - 1][1];
  }

  // Net realized gains against harvested losses + carryforward.
  // Returns taxable gain for the year and the new carryforward.
  function netCapGain(realized, harvested, carryforward) {
    const offset = harvested + carryforward;
    const taxableGain = Math.max(0, realized - offset);
    const newCarryforward = Math.max(0, offset - realized);
    return { taxableGain, newCarryforward };
  }

  return {
    FED_BRK, FED_STD, CA_BRK, CA_STD, LTCG_BRK, NIIT, NIIT_MAGI,
    fedTax, caTax, fedTopRate, caTopRate, fedBracketCeiling,
    ordinaryStack, fedLtcgTax, niitTax, ltcgTax, topLtcgRate, netCapGain,
  };
})();
