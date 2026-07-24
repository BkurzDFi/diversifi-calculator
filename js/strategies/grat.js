/* ============================================================
   Strategy · Rolling GRATs (mirrors the planning spreadsheet's
   quarterly-vintage illustration).

   Engine model — internally consistent with the balance sheet:
   contributions move real dollars from brokerage/concentrated
   (in-kind, no tax) into live GRAT vintages (still client
   wealth). Each vintage pays its annuity back to the client
   over the term; growth above the 7520 hurdle passes to the
   heirs' trust at maturity — out of the estate, gift-tax free.
   After initial deployment, annuity payments are recycled into
   new vintages ("rolling").

   Payment schedule follows the spreadsheet: a 2-year GRAT pays
   52.5% / 47.5% of principal, each grossed up by the 7520 rate
   (payments sum to C × (1 + r) — zeroed out).

   The detail panel additionally reproduces the spreadsheet's
   standalone 40-vintage historical illustration exactly
   (anchor: ≈ $21.4M passed to heirs, ≈ $8.56M est. taxes saved).
   ============================================================ */
window.DFI = window.DFI || {};
DFI.strategies = DFI.strategies || {};

DFI.strategies.grat = (function () {
  const U = DFI.util;

  // Rolling 12-month returns per quarterly vintage from the planning
  // spreadsheet's GRAT illustration (12-2014 … 09-2024), in %.
  const ROLL12 = [9.70, 3.56, 0.44, 16.67, 4.60, 21.13, 27.99, 22.62, 31.47, 20.88,
    24.71, 27.88, -0.96, 12.20, 10.26, 1.42, 37.57, 6.89, 28.31, 46.15,
    47.48, 64.50, 46.18, 30.20, 28.31, 17.50, -20.05, -24.33, -33.65, -15.75,
    28.19, 31.78, 53.70, 42.28, 32.46, 36.23, 25.91, 5.39, 14.47, 22.67];
  // Annual sequence for the engine's "historical" mode (every 4th quarter).
  const HIST = ROLL12.filter((_, i) => i % 4 === 0).map((r) => r / 100);

  // Principal shares per payment year (2-yr schedule from the spreadsheet;
  // equal shares for other terms), each grossed up by the 7520 rate.
  function paymentShares(term) {
    if (term === 2) return [0.525, 0.475];
    return Array.from({ length: term }, () => 1 / term);
  }
  function payments(C, r, term) {
    return paymentShares(term).map((s) => C * s * (1 + r));
  }

  function engineReturn(g, yearIndex) {
    return g.returnMode === 'fixed' ? g.fixedReturn / 100 : HIST[(yearIndex - 1) % HIST.length];
  }

  // Fund a new vintage in-kind: brokerage first, then concentrated
  // (no gain realized — a grantor-trust transfer, not a sale).
  function fundFromEstate(acct, amount) {
    let need = amount, moved = 0;
    if (acct.brokerage.value > 0) {
      const w = Math.min(acct.brokerage.value, need);
      const frac = w / acct.brokerage.value;
      acct.brokerage.basis -= acct.brokerage.basis * frac;
      acct.brokerage.value -= w; need -= w; moved += w;
    }
    if (need > 0) {
      const r = DFI.projection.takeConcentrated(acct, need, 'lowGainFirst');
      need -= r.taken; moved += r.taken;
    }
    if (need > 0) {
      const w = Math.min(acct.cash.value, need);
      acct.cash.value -= w; need -= w; moved += w;
    }
    return moved;
  }

  function init(S) {
    const g = S.strategies.grat;
    return {
      vintages: [],            // {startYear, C, pays:[], value, age}
      deployed: 0,
      contributedTotal: 0,
      recycledTotal: 0,
      passedToHeirs: 0,
      annuitiesReturned: 0,
      feesToDate: 0,
      matured: [],             // engine illustration rows
      annualContribution: g.totalDeploy / g.termYears,
      quarterly: g.totalDeploy / (g.termYears * 4),
    };
  }

  function applyYear(ctx, yr, acct, S) {
    const g = S.strategies.grat;
    const r = g.rate7520 / 100;
    const term = Math.max(1, Math.round(g.termYears));
    const H = S.assumptions.horizonYears;
    // In a Monte Carlo draw, GRAT assets ride the same market as the portfolio —
    // this is where GRAT upside-capture shows up honestly in the bands.
    const ret = yr.mcReturns ? yr.mcReturns.brokerage / 100 : engineReturn(g, yr.index);
    const fee4 = g.annualFee * 4;    // one annualized vintage = 4 quarterly GRATs

    // Age live vintages: grow, pay admin fee, pay this year's annuity back.
    let annuityThisYear = 0;
    const maturedNow = [];
    for (const v of ctx.vintages) {
      const pay = v.pays[v.age];
      v.age += 1;
      v.returns.push(ret);
      v.value = v.value * (1 + ret) - fee4 - pay;
      acct.brokerage.value += pay;
      acct.brokerage.basis += pay;
      annuityThisYear += pay;
      yr.fees += fee4;
      ctx.feesToDate += fee4;
      if (v.age >= term) maturedNow.push(v);
    }
    ctx.annuitiesReturned += annuityThisYear;

    // Matured vintages: positive remainder passes to the heirs' trust.
    for (const v of maturedNow) {
      const remainder = Math.max(0, v.value);
      acct.gratHeirs.value += remainder;
      ctx.passedToHeirs += remainder;
      yr.transfersToHeirs += remainder;
      ctx.matured.push({ startYear: v.startYear, C: v.C, returns: v.returns.slice(), remainder });
      ctx.vintages = ctx.vintages.filter((x) => x !== v);
    }

    // New vintage: fresh dollars during deployment; afterwards (if rolling)
    // recycle the annuity payments received this year. The last vintage must
    // be able to mature within the horizon.
    if (yr.index + term <= H) {
      const deploying = ctx.deployed < g.totalDeploy;
      const target = deploying
        ? Math.min(ctx.annualContribution, g.totalDeploy - ctx.deployed)
        : (g.rolling ? Math.min(ctx.annualContribution, annuityThisYear) : 0);
      if (target > 0) {
        const funded = fundFromEstate(acct, target);
        if (funded > 0) {
          ctx.vintages.push({
            startYear: yr.year, C: funded, pays: payments(funded, r, term),
            value: funded, age: 0, returns: [],
          });
          if (deploying) ctx.deployed += funded; else ctx.recycledTotal += funded;
          ctx.contributedTotal += funded;
        }
      }
    }

    acct.gratAssets.value = U.sum(ctx.vintages, (v) => v.value);
  }

  /* ---- standalone spreadsheet-replica illustration (detail panel) ----
     40 quarterly vintages, 2-yr terms, returns from ROLL12 exactly as in
     the planning spreadsheet. Independent of the engine. */
  function spreadsheetIllustration(quarterly, r7520, fee) {
    const rows = [];
    let totalPassed = 0, totalContrib = 0;
    for (let i = 0; i < ROLL12.length; i++) {
      const C = quarterly;
      const r1 = ROLL12[i] / 100;
      const r2 = i + 4 < ROLL12.length ? ROLL12[i + 4] / 100 : null;
      const [A1, A2] = payments(C, r7520, 2);
      const v1 = C * (1 + r1) - fee - A1;
      const inProgress = r2 === null;
      const remainder = inProgress ? null : Math.max(0, v1 * (1 + r2) - fee - A2);
      totalContrib += C;
      if (remainder !== null) totalPassed += remainder;
      rows.push({ n: i + 1, C, r1, r2, A1, remainder, inProgress });
    }
    return { rows, totalPassed, totalContrib };
  }

  function detail(ctx, S) {
    const g = S.strategies.grat;
    const sheet = spreadsheetIllustration(ctx.quarterly, g.rate7520 / 100, g.annualFee);
    return {
      ...ctx,
      estateTaxRate: g.estateTaxRate / 100,
      liveVintages: ctx.vintages.length,
      sheet,
    };
  }

  function summary(ctx) {
    return {
      label: 'Rolling GRATs',
      headline: `${U.money(ctx.passedToHeirs)} passed to heirs across ${ctx.matured.length} matured vintages`,
    };
  }

  return { id: 'grat', label: 'Rolling GRATs', color: 'var(--bluedk)', ROLL12, HIST, payments, spreadsheetIllustration, init, applyYear, detail, summary };
})();
