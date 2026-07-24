/* ============================================================
   DiversiFi Calculator · state — single client-state object,
   localStorage persistence, demo preset (mirrors the planning
   spreadsheet: ~$31.3M client, Meta/Nvidia/Roblox/OpenAI).
   Global namespace: DFI.state
   ============================================================ */
window.DFI = window.DFI || {};

DFI.state = (function () {
  const KEY = 'diversifi_calc_v1';
  const SCENARIO_KEY = 'diversifi_calc_scenarios_v1';

  function demo() {
    return {
      profile: {
        clientName: 'Sample Client',
        filingStatus: 'mfj',
        w2Income: 850000,
        otherIncome: 0,
        w2EndYear: 2028,          // W-2 income stops (retirement)
      },
      assets: {
        cash:       { value: 989000 },
        brokerage:  { value: 5075465, basis: 5075465 },
        concentrated: [
          { id: 'c1', ticker: 'META (Non-Managed)',   value: 4798905, basis: 701211,  managed: false, targetPct: 25.00 },
          { id: 'c2', ticker: 'META (Managed)',       value: 2609919, basis: 791880,  managed: true,  targetPct: 15.00 },
          { id: 'c3', ticker: 'NVDA (Managed)',       value: 1476720, basis: 115129,  managed: true,  targetPct: 15.85 },
          { id: 'c4', ticker: 'RBLX (Non-Managed)',   value: 1570964, basis: 1133979, managed: false, targetPct: 5.00 },
          { id: 'c5', ticker: 'OpenAI (Employer)',    value: 8607003, basis: 0,       managed: false, targetPct: 39.15 },
        ],
        illiquid:   { value: 4052992, basis: 1352992 },
        pretax:     { value: 1960455 },
        roth:       { value: 0 },
        child529:   { value: 119379 },
      },
      spending: { annual: 348000 },
      cashFlows: [
        { id: 'f1', description: 'Toronto Home',    amount: 350000, startYear: 2026, endYear: 2026, fundFrom: 'portfolio' },
        { id: 'f2', description: "Isaac's College", amount: 116000, startYear: 2031, endYear: 2034, fundFrom: '529' },
      ],
      targets: {
        concentrationPct: 30,     // target concentrated stock as % of total portfolio
      },
      buckets: {
        safeRate: 3.5,            // "safe" distribution rate on retirement bucket (%)
        bufferPct: 50,            // buffer bucket as % of retirement bucket
      },
      returns: {                  // expected annual return by asset class (%)
        cash: 2.0,
        brokerage: 7.0,
        concentrated: 7.0,        // = brokerage by default so strategy deltas isolate tax/estate effects
        illiquid: 8.0,
        retirement: 6.5,
        child529: 5.0,
      },
      strategies: {
        quantinno: {
          enabled: true,
          exchangeExposure: '145/45',
          overlayAllocation: 5200000,
          overlayExposure: '145/45',
          lossRate: 10,           // % of managed assets harvested as losses per year
          mgmtFee: 0.5,           // % of managed assets
          financingSpread: 0.75,  // % on the short book
        },
        cache: {
          enabled: false,
          contribution: 4000000,
          feeRate: 0.7,           // % annual fund fee drag
          lockupYears: 7,
          returnRate: 7.0,        // diversified basket return, before fee
          exit: 'stepUp',         // 'stepUp' | 'sell'
        },
        crt: {
          enabled: false,
          contribution: 2000000,
          payoutRate: 5.0,        // unitrust % of trust balance per year
          termYears: 20,
          yieldPct: 2.0,          // portion of trust return that is ordinary income (WIFO tier 1)
          returnRate: 6.5,
        },
        grat: {
          enabled: true,
          totalDeploy: 15400000,
          termYears: 2,
          rate7520: 4.0,
          rolling: true,
          returnMode: 'fixed',      // 'fixed' | 'historical'
          fixedReturn: 7.0,         // keep in line with the asset-class return for an apples-to-apples delta
          annualFee: 2750,          // per-vintage annual admin fee (e.g. Valur)
          estateTaxRate: 40,
        },
        roth: {
          enabled: false,
          bracketCeiling: 24,     // convert up to top of this federal bracket (%)
          maxAnnual: 500000,
          heirOrdinaryRate: 40,   // rate heirs/client eventually pay on pre-tax dollars (%)
        },
      },
      assumptions: {
        startYear: 2026,
        horizonYears: 20,
        estateExemption: 30000000, // combined MFJ (editable)
        exemptionGrowthPct: 2.5,   // exemption is inflation-indexed
        estateTaxRate: 40,
        heirOrdinaryRate: 40,      // IRD haircut on pre-tax at death (%)
      },
      mc: {
        enabled: false,
        trials: 300,
        equityVol: 16,             // systematic equity volatility (% / yr)
        stockVol: 25,              // extra single-stock volatility on concentrated positions
      },
      ui: {
        present: false,            // client-facing "Present mode" hides advisor knobs
      },
    };
  }

  let S = load() || demo();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      // Merge over demo so newly added fields get defaults.
      return deepMerge(demo(), parsed);
    } catch (e) { return null; }
  }
  function deepMerge(base, over) {
    if (Array.isArray(over)) return over;
    if (over && typeof over === 'object' && base && typeof base === 'object') {
      const out = { ...base };
      for (const k of Object.keys(over)) out[k] = deepMerge(base[k], over[k]);
      return out;
    }
    return over === undefined ? base : over;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }
  function reset() {
    S = demo();
    save();
    return S;
  }

  /* ---- named scenario save/compare ---- */
  function scenarios() {
    try { return JSON.parse(localStorage.getItem(SCENARIO_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveScenario(name, snapshot) {
    const list = scenarios().filter((s) => s.name !== name);
    list.push({ name, savedAt: new Date().toISOString(), state: DFI.util.deepClone(S), snapshot });
    localStorage.setItem(SCENARIO_KEY, JSON.stringify(list));
  }
  function deleteScenario(name) {
    localStorage.setItem(SCENARIO_KEY, JSON.stringify(scenarios().filter((s) => s.name !== name)));
  }
  function loadScenario(name) {
    const hit = scenarios().find((s) => s.name === name);
    if (hit) { S = deepMerge(demo(), hit.state); save(); }
    return S;
  }

  /* ---- derived helpers ---- */
  const totalConcentrated = () => DFI.util.sum(S.assets.concentrated, (p) => p.value);
  const totalAssets = () =>
    S.assets.cash.value + S.assets.brokerage.value + totalConcentrated() +
    S.assets.illiquid.value + S.assets.pretax.value + S.assets.roth.value + S.assets.child529.value;

  // Fill a raw saved state with defaults for any fields added since it was saved.
  const materialize = (raw) => deepMerge(demo(), raw);

  return {
    get: () => S,
    save, reset, demo, materialize,
    scenarios, saveScenario, deleteScenario, loadScenario,
    totalConcentrated, totalAssets,
  };
})();
