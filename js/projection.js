/* ============================================================
   DiversiFi Calculator · projection — year-by-year engine.

   run(S, strategyIds) simulates the client's balance sheet from
   startYear over the horizon. Strategies are plug-in modules
   (DFI.strategies.<id>) implementing:
     init(S, acct)              -> ctx   (may move money between accounts)
     applyYear(ctx, yr, acct, S)         (mutate the year context)
     detail(ctx, S)             -> data for its detail panel
     summary(ctx)               -> {label, ...headline numbers}

   Baseline = run(S, []) — hold everything, fund needs by selling.
   Plan     = run(S, enabled). Delta = strategy benefit.
   ============================================================ */
window.DFI = window.DFI || {};

DFI.projection = (function () {
  const U = DFI.util, T = DFI.tax;

  // applyYear order: income-affecting first; GRAT last (transfer only).
  const APPLY_ORDER = ['roth', 'crt', 'quantinno', 'cache', 'grat'];
  // init order: cache/crt carve positions out first, quantinno plans on the rest.
  const INIT_ORDER = ['cache', 'crt', 'quantinno', 'grat', 'roth'];

  function cloneAccounts(S) {
    const a = S.assets;
    return {
      cash:       { value: a.cash.value },
      brokerage:  { value: a.brokerage.value, basis: a.brokerage.basis },
      concentrated: a.concentrated.map((p) => ({ ...p })),
      illiquid:   { value: a.illiquid.value, basis: a.illiquid.basis },
      pretax:     { value: a.pretax.value },
      roth:       { value: a.roth.value },
      child529:   { value: a.child529.value },
      cacheFund:  { value: 0, basis: 0, lockedUntil: 0 },
      crtTrust:   { value: 0 },
      gratAssets: { value: 0 },   // live GRAT vintages (still client wealth)
      gratHeirs:  { value: 0 },
      charity:    { value: 0 },
    };
  }

  const concTotal = (acct) => U.sum(acct.concentrated, (p) => p.value);
  // Client net worth (CRT trust, GRAT heirs pool, and charity sit outside;
  // live GRAT vintages are still the client's until remainders pass).
  const netWorth = (acct) =>
    acct.cash.value + acct.brokerage.value + concTotal(acct) + acct.illiquid.value +
    acct.pretax.value + acct.roth.value + acct.child529.value + acct.cacheFund.value +
    acct.gratAssets.value;

  // Sell $amount of concentrated stock, lowest gain-ratio lots first
  // (tax-smart) or highest first (for CRT/Cache contributions in kind).
  function takeConcentrated(acct, amount, order = 'lowGainFirst') {
    const ratio = (p) => (p.value > 0 ? Math.max(p.value - p.basis, 0) / p.value : 0);
    const ordered = [...acct.concentrated].sort((x, y) =>
      order === 'lowGainFirst' ? ratio(x) - ratio(y) : ratio(y) - ratio(x));
    let remaining = amount, gain = 0, taken = 0, basisTaken = 0;
    for (const p of ordered) {
      if (remaining <= 0) break;
      const slice = Math.min(p.value, remaining);
      const frac = p.value > 0 ? slice / p.value : 0;
      const sliceBasis = p.basis * frac;
      gain += Math.max(slice - sliceBasis, 0);
      p.value -= slice; p.basis -= sliceBasis;
      taken += slice; basisTaken += sliceBasis; remaining -= slice;
    }
    return { taken, gain, basisTaken };
  }

  // Withdraw net cash for spending/taxes. Order: cash → brokerage →
  // concentrated → pre-tax (grossed up). Realized gains are taxed the
  // FOLLOWING year (paid at filing). Returns shortfall if assets ran out.
  function withdraw(acct, amount, yr, S) {
    let need = amount;

    const fromCash = Math.min(acct.cash.value, need);
    acct.cash.value -= fromCash; need -= fromCash;

    if (need > 0 && acct.brokerage.value > 0) {
      const w = Math.min(acct.brokerage.value, need);
      const frac = w / acct.brokerage.value;
      const gain = Math.max(w - acct.brokerage.basis * frac, 0);
      acct.brokerage.basis -= acct.brokerage.basis * frac;
      acct.brokerage.value -= w;
      yr.nextYearGains += gain;
      need -= w;
    }

    if (need > 0 && concTotal(acct) > 0) {
      const r = takeConcentrated(acct, need, 'lowGainFirst');
      yr.nextYearGains += r.gain;
      need -= r.taken;
    }

    if (need > 0 && acct.pretax.value > 0) {
      // Gross up so the net covers the need; the tax slice is paid now.
      const rate = Math.min(0.50,
        T.fedTopRate(Math.max(0, yr.grossOrdinary - T.FED_STD[S.profile.filingStatus]), S.profile.filingStatus) +
        T.caTopRate(Math.max(0, yr.grossOrdinary - T.CA_STD[S.profile.filingStatus]), S.profile.filingStatus));
      const gross = Math.min(acct.pretax.value, need / (1 - rate));
      acct.pretax.value -= gross;
      yr.taxesPaid += gross * rate;
      need -= gross * (1 - rate);
    }

    if (need > 0 && acct.roth.value > 0) {
      const w = Math.min(acct.roth.value, need);
      acct.roth.value -= w; need -= w;
    }

    return need; // >0 means shortfall
  }

  function activeCashNeeds(S, year) {
    let portfolio = 0, from529 = 0;
    for (const f of S.cashFlows) {
      if (year >= f.startYear && year <= f.endYear && f.amount > 0) {
        if (f.fundFrom === '529') from529 += f.amount; else portfolio += f.amount;
      }
    }
    return { portfolio, from529 };
  }

  // opts.sellNow: instead of holding, sell concentrated stock down to the
  // target allocation in year 1, pay the capital-gains bill, reinvest
  // diversified — the "just sell it" alternative to the strategy plan.
  function run(S, strategyIds, opts = {}) {
    const acct = cloneAccounts(S);
    const status = S.profile.filingStatus;
    const H = S.assumptions.horizonYears;
    const start = S.assumptions.startYear;
    const R = S.returns;

    const mods = INIT_ORDER.filter((id) => strategyIds.includes(id) && DFI.strategies[id]);
    const ctxs = {};
    for (const id of mods) ctxs[id] = DFI.strategies[id].init(S, acct);
    const applyMods = APPLY_ORDER.filter((id) => strategyIds.includes(id) && DFI.strategies[id]);

    let lossCarry = 0, dedCarry = 0, pendingGains = 0;
    let cumTaxes = 0, cumFees = 0, cumLosses = 0;
    const rows = [];

    // Year 0 = today: snapshot before any growth, income, or flows.
    const nw0 = netWorth(acct);
    rows.push({
      index: 0, year: start, netWorth: nw0,
      cash: acct.cash.value, brokerage: acct.brokerage.value,
      concentrated: concTotal(acct), illiquid: acct.illiquid.value,
      pretax: acct.pretax.value, roth: acct.roth.value, child529: acct.child529.value,
      cacheFund: acct.cacheFund.value, crtTrust: acct.crtTrust.value,
      gratAssets: acct.gratAssets.value, gratHeirs: 0, charity: 0,
      concentrationPct: nw0 > 0 ? concTotal(acct) / nw0 : 0,
      grossOrdinary: 0, conversionIncome: 0, crtPayout: 0, realizedGains: 0, netGain: 0,
      harvestedLosses: 0, lossCarry: 0, deductionUsed: 0,
      fedMarginal: 0, caMarginal: 0, taxesPaid: 0, cumTaxes: 0, fees: 0, cumFees: 0,
      cumLosses: 0, shortfall: 0, snapshot: true,
    });

    for (let i = 1; i <= H; i++) {
      const year = start + i;
      const w2 = year <= S.profile.w2EndYear ? S.profile.w2Income : 0;
      // This year's return set (%): fixed inputs, or a Monte Carlo draw.
      const RY = (opts.returns && opts.returns[i - 1]) || R;
      const yr = {
        index: i, year, w2,
        otherIncome: S.profile.otherIncome,
        grossOrdinary: w2 + S.profile.otherIncome,   // strategies add conversion income
        conversionIncome: 0,
        mcReturns: opts.returns ? RY : null,          // strategies share the MC draw
        crtPayout: 0,          // capital-gain tier of CRT payout
        crtOrdinary: 0,        // ordinary-income tier
        crtCorpus: 0,          // tax-free corpus tier
        realizedGains: pendingGains,   // last year's withdrawal gains hit this filing
        harvestedLosses: 0,
        deductionAdded: 0,
        fees: 0,
        transfersToHeirs: 0,
        taxesPaid: 0,
        nextYearGains: 0,
        shortfall: 0,
        notes: [],
      };

      if (opts.sellNow && i === 1) {
        const totalNow = netWorth(acct);
        const saleNeed = Math.max(concTotal(acct) - totalNow * (S.targets.concentrationPct / 100), 0);
        if (saleNeed > 0) {
          const r = takeConcentrated(acct, saleNeed, 'lowGainFirst');
          yr.realizedGains += r.gain;   // taxed this year — the cost of selling outright
          acct.brokerage.value += r.taken;
          acct.brokerage.basis += r.taken;
        }
      }

      for (const id of applyMods) DFI.strategies[id].applyYear(ctxs[id], yr, acct, S);
      yr.grossOrdinary = yr.w2 + yr.otherIncome + yr.conversionIncome + yr.crtOrdinary;

      /* ---- tax step ---- */
      const gainsPool = yr.realizedGains + yr.crtPayout;   // CRT capital-gain tier taxed as LTCG
      const netted = T.netCapGain(gainsPool, yr.harvestedLosses, lossCarry);
      lossCarry = netted.newCarryforward;
      const netGain = netted.taxableGain;

      const agi = yr.grossOrdinary + netGain;
      const dedAvailable = dedCarry + yr.deductionAdded;
      const dedUsed = Math.min(dedAvailable, 0.30 * agi);  // 30%-of-AGI cap for appreciated stock gifts
      dedCarry = dedAvailable - dedUsed;

      const fedOrdTaxable = Math.max(0, yr.grossOrdinary - T.FED_STD[status] - dedUsed);
      const caOrdTaxable  = Math.max(0, yr.grossOrdinary - T.CA_STD[status] - dedUsed);
      const fedOrd = T.fedTax(fedOrdTaxable, status);
      const fedLtcg = T.fedLtcgTax(netGain, fedOrdTaxable, status);
      const niit = T.niitTax(netGain, agi, status);
      const caAll = T.caTax(caOrdTaxable + netGain, status);  // CA taxes gains as ordinary
      const tax = fedOrd + fedLtcg + niit + caAll + yr.taxesPaid;
      yr.taxesPaid = tax;

      /* ---- cash step ---- */
      const needs = activeCashNeeds(S, year);
      if (needs.from529 > 0) {
        const from529 = Math.min(acct.child529.value, needs.from529);
        acct.child529.value -= from529;
        needs.portfolio += needs.from529 - from529;  // leftover falls to portfolio
      }
      const cashIn = yr.w2 + yr.otherIncome + yr.crtPayout + yr.crtOrdinary + yr.crtCorpus;
      const cashOut = S.spending.annual + needs.portfolio + tax + yr.fees;
      const net = cashIn - cashOut;
      if (net > 0) {
        acct.brokerage.value += net;
        acct.brokerage.basis += net;
      } else if (net < 0) {
        yr.shortfall = withdraw(acct, -net, yr, S);
      }
      pendingGains = yr.nextYearGains;

      /* ---- growth step ---- */
      const g = (x) => x / 100;
      acct.cash.value       *= 1 + g(RY.cash);
      acct.brokerage.value  *= 1 + g(RY.brokerage);
      acct.concentrated.forEach((p) => { p.value *= 1 + g(RY.concentrated); });
      acct.illiquid.value   *= 1 + g(RY.illiquid);
      acct.pretax.value     *= 1 + g(RY.retirement);
      acct.roth.value       *= 1 + g(RY.retirement);
      acct.child529.value   *= 1 + g(RY.child529);
      if (acct.cacheFund.value > 0) {
        // In an MC draw the fund's diversified basket moves with the market.
        const cr = opts.returns ? RY.brokerage : S.strategies.cache.returnRate;
        acct.cacheFund.value *= 1 + g(cr) - g(S.strategies.cache.feeRate);
      }
      // CRT trust growth happens inside the CRT module (it tracks income tiers).
      // gratAssets grow inside the GRAT module (vintage by vintage);
      // the heirs' pool is diversified trust assets — brokerage rate.
      if (acct.gratHeirs.value > 0) acct.gratHeirs.value *= 1 + g(RY.brokerage);

      cumTaxes += tax; cumFees += yr.fees; cumLosses += yr.harvestedLosses;

      const nw = netWorth(acct);
      rows.push({
        index: i, year, netWorth: nw,
        cash: acct.cash.value, brokerage: acct.brokerage.value,
        concentrated: concTotal(acct), illiquid: acct.illiquid.value,
        pretax: acct.pretax.value, roth: acct.roth.value, child529: acct.child529.value,
        cacheFund: acct.cacheFund.value, crtTrust: acct.crtTrust.value,
        gratAssets: acct.gratAssets.value,
        gratHeirs: acct.gratHeirs.value, charity: acct.charity.value,
        concentrationPct: nw > 0 ? concTotal(acct) / nw : 0,
        grossOrdinary: yr.grossOrdinary, conversionIncome: yr.conversionIncome,
        crtPayout: yr.crtPayout, crtOrdinary: yr.crtOrdinary, crtCorpus: yr.crtCorpus,
        realizedGains: gainsPool, netGain,
        harvestedLosses: yr.harvestedLosses, lossCarry, deductionUsed: dedUsed,
        fedMarginal: T.fedTopRate(fedOrdTaxable, status),
        caMarginal: T.caTopRate(caOrdTaxable + netGain, status),
        taxesPaid: tax, cumTaxes, fees: yr.fees, cumFees, cumLosses,
        shortfall: yr.shortfall,
      });
    }

    /* ---- horizon metrics ---- */
    const A = S.assumptions;
    const last = rows[rows.length - 1];
    const heirRate = A.heirOrdinaryRate / 100;
    const estRate = A.estateTaxRate / 100;
    const ltRate = T.topLtcgRate(status);

    // Liquidate-today view: embedded gains taxed at top LTCG, pre-tax at heir/ordinary rate.
    let embedded = Math.max(acct.brokerage.value - acct.brokerage.basis, 0) +
      U.sum(acct.concentrated, (p) => Math.max(p.value - p.basis, 0)) +
      Math.max(acct.illiquid.value - acct.illiquid.basis, 0);
    let cacheEmbedded = Math.max(acct.cacheFund.value - acct.cacheFund.basis, 0);
    embedded += cacheEmbedded;
    const afterTax = last.netWorth - embedded * ltRate - acct.pretax.value * heirRate;

    // Heirs view: step-up wipes embedded gains; pre-tax is IRD; estate tax above
    // the exemption, which is indexed (compounds at exemptionGrowthPct to horizon).
    const exemptionAtHorizon = A.estateExemption * Math.pow(1 + (A.exemptionGrowthPct || 0) / 100, H);
    const estateTax = Math.max(0, last.netWorth - exemptionAtHorizon) * estRate;
    const toHeirs = last.netWorth - estateTax - acct.pretax.value * heirRate + acct.gratHeirs.value;

    const summary = {
      netWorth: last.netWorth, afterTax, toHeirs, estateTax,
      cumTaxes, cumFees, cumLosses,
      gratPool: acct.gratHeirs.value, charity: acct.charity.value,
      crtTrust: acct.crtTrust.value, pretax: acct.pretax.value, roth: acct.roth.value,
      shortfallYears: rows.filter((r) => r.shortfall > 1).map((r) => r.year),
    };

    return { rows, summary, ctxs, acct };
  }

  /* ---- Monte Carlo ----------------------------------------------------
     Seeded trials with one systematic equity shock per year plus an
     idiosyncratic shock for the concentrated single-stock positions.
     Hold and plan run on the SAME draws (common random numbers), so the
     difference between them is the strategies, not luck.               */
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(rnd) {
    let u = 0, v = 0;
    while (!u) u = rnd(); while (!v) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function monteCarlo(S, strategyIds, cfg) {
    const trials = U.clamp(cfg.trials || 300, 20, 2000);
    const vol = cfg.equityVol;        // pct points, systematic
    const idio = cfg.stockVol;        // pct points, single-stock extra
    const H = S.assumptions.horizonYears;
    const R = S.returns;
    const rnd = mulberry32(cfg.seed || 1234);

    const famHold = [], famPlan = [];         // [trial][year]
    const heirsHold = [], heirsPlan = [];
    for (let t = 0; t < trials; t++) {
      const returns = [];
      for (let i = 0; i < H; i++) {
        const zs = gauss(rnd), zi = gauss(rnd);
        returns.push({
          cash: R.cash,
          brokerage: R.brokerage + vol * zs,
          concentrated: R.concentrated + vol * zs + idio * zi,
          illiquid: R.illiquid + vol * zs,
          retirement: R.retirement + vol * 0.6 * zs,
          child529: R.child529 + vol * 0.5 * zs,
        });
      }
      const hold = run(S, [], { returns });
      const plan = run(S, strategyIds, { returns });
      famHold.push(hold.rows.map((r) => r.netWorth + r.gratHeirs));
      famPlan.push(plan.rows.map((r) => r.netWorth + r.gratHeirs));
      heirsHold.push(hold.summary.toHeirs);
      heirsPlan.push(plan.summary.toHeirs);
    }

    const pct = (sorted, q) => sorted[Math.floor(q * (sorted.length - 1))];
    const bandOf = (fam) => {
      const p10 = [], p50 = [], p90 = [];
      for (let i = 0; i <= H; i++) {
        const col = fam.map((row) => row[i]).sort((a, b) => a - b);
        p10.push(pct(col, 0.10)); p50.push(pct(col, 0.50)); p90.push(pct(col, 0.90));
      }
      return { p10, p50, p90 };
    };
    // Win = more wealth reaches heirs than holding, same market draw.
    let wins = 0;
    for (let t = 0; t < trials; t++) if (heirsPlan[t] >= heirsHold[t]) wins++;
    heirsHold.sort((a, b) => a - b); heirsPlan.sort((a, b) => a - b);

    return {
      trials,
      hold: bandOf(famHold), plan: bandOf(famPlan),
      heirs: {
        hold: { p10: pct(heirsHold, 0.10), p50: pct(heirsHold, 0.50), p90: pct(heirsHold, 0.90) },
        plan: { p10: pct(heirsPlan, 0.10), p50: pct(heirsPlan, 0.50), p90: pct(heirsPlan, 0.90) },
      },
      probPlanWins: wins / trials,
    };
  }

  return { run, monteCarlo, cloneAccounts, takeConcentrated };
})();
