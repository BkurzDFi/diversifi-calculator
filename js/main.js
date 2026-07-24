/* ============================================================
   DiversiFi Calculator · main — recalc pipeline, tab router,
   scenarios, print, and console self-test.
   ============================================================ */
window.DFI = window.DFI || {};

DFI.main = (function () {
  const U = DFI.util;
  let lastRun = null;

  const enabledIds = (S) => Object.keys(S.strategies).filter((id) => S.strategies[id].enabled && DFI.strategies[id]);

  function recalc() {
    const S = DFI.state.get();
    const enabled = enabledIds(S);

    const baseline = DFI.projection.run(S, []);
    const sellToday = DFI.projection.run(S, [], { sellNow: true });
    const plan = DFI.projection.run(S, enabled);
    const solos = {};
    for (const id of enabled) solos[id] = DFI.projection.run(S, [id]);
    const mc = S.mc.enabled
      ? DFI.projection.monteCarlo(S, enabled, { trials: S.mc.trials, equityVol: S.mc.equityVol, stockVol: S.mc.stockVol, seed: 1234 })
      : null;

    lastRun = { S, baseline, sellToday, plan, solos, mc };

    DFI.ui.results.renderKPIs(S, baseline, plan);
    DFI.ui.allocation.renderAllocation(S);
    DFI.ui.allocation.renderBuckets(S, baseline, plan);
    DFI.ui.strategyPanels.renderDetail(S, plan);
    DFI.ui.results.renderResults(S, baseline, plan, solos, sellToday, mc);
    DFI.ui.results.renderTax(S, baseline, plan);
    U.$('preparedFor').textContent = `Prepared for ${S.profile.clientName} · ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`;
    return lastRun;
  }

  /* ---- tabs ---- */
  const VIEWS = ['profile', 'strategies', 'allocation', 'buckets', 'detail', 'results', 'tax'];
  const INTRO = {
    profile: ['Step 1 · Gather', 'Enter what you know about the client — income, assets, and any known future cash needs. The right-hand panel holds <b>advisor assumptions</b> (return and tax rates) you control; everything else is client data. Hover any <b>ⓘ</b> for a plain-English explanation.'],
    strategies: ['Step 2 · Choose', 'Switch strategies on or off and set their key terms. Each card summarizes what the strategy does; the <b>ⓘ</b> on every input explains the finer points.'],
    allocation: ['Review', 'Where the portfolio sits <b>today</b> versus the <b>target</b> mix — and the embedded gain that must be worked off to get there without a big tax bill.'],
    buckets: ['Review', 'How total resources divide into goal, retirement-income, buffer, and generational pools — today and at the horizon.'],
    detail: ['Explain', 'The mechanics and sizing behind each active strategy — the “how it works” you can walk a client through.'],
    results: ['Step 3 · Compare', 'The bottom line: <b>hold</b> vs. <b>sell today</b> vs. the <b>strategy plan</b> over your horizon. Toggle Monte Carlo to show the full range of outcomes, and use the horizon buttons (top right) to change the timeframe.'],
    tax: ['Review', 'Year-by-year taxes under the plan — ordinary income, realized gains, harvested losses, conversions, and marginal rates.'],
  };
  function setView(v) {
    VIEWS.forEach((x) => {
      U.$(`view-${x}`).classList.toggle('hidden', x !== v);
      U.$(`tab-${x}`).classList.toggle('on', x === v);
    });
    const intro = INTRO[v];
    U.$('viewIntro').innerHTML = intro ? `<span class="step">${intro[0]}</span><span>${intro[1]}</span>` : '';
    window.scrollTo({ top: 0 });
  }

  /* ---- horizon segmented control (in KPI bar) ---- */
  function syncHorizon() {
    const S = DFI.state.get();
    document.querySelectorAll('#horizonSeg button').forEach((btn) => {
      btn.classList.toggle('on', Number(btn.dataset.h) === S.assumptions.horizonYears);
    });
  }
  function wireHorizon() {
    document.querySelectorAll('#horizonSeg button').forEach((btn) => {
      btn.addEventListener('click', () => {
        DFI.state.get().assumptions.horizonYears = Number(btn.dataset.h);
        syncHorizon();
        DFI.state.save(); recalc();
      });
    });
  }

  /* ---- scenarios ---- */
  function refreshScenarioList() {
    const sel = U.$('scenarioList');
    const list = DFI.state.scenarios();
    sel.innerHTML = `<option value="">Scenarios…</option>` + list.map((s) =>
      `<option value="${U.esc(s.name)}">${U.esc(s.name)}</option>`).join('');
  }
  function wireActions() {
    U.$('saveScenario').addEventListener('click', () => {
      const name = prompt('Scenario name:', DFI.state.get().profile.clientName + ' — ' + new Date().toLocaleDateString());
      if (!name) return;
      DFI.state.saveScenario(name);
      refreshScenarioList();
    });
    U.$('scenarioList').addEventListener('change', (e) => {
      if (!e.target.value) return;
      DFI.state.loadScenario(e.target.value);
      boot(false);
    });
    U.$('resetBtn').addEventListener('click', () => {
      if (!confirm('Reset all inputs to the sample client?')) return;
      DFI.state.reset();
      boot(false);
    });
    U.$('presentBtn').addEventListener('click', () => {
      const S = DFI.state.get();
      S.ui.present = !S.ui.present;
      DFI.state.save();
      applyPresent();
      DFI.ui.inputs.resetStep();          // assumptions step is hidden in present mode
      recalc();                           // re-render present-mode-dependent views (e.g. Results disclosures)
      if (S.ui.present) setView('results');
    });
    U.$('printBtn').addEventListener('click', () => { buildPrintReport(); window.print(); });
    window.addEventListener('beforeprint', buildPrintReport);           // covers Cmd+P too
    window.addEventListener('afterprint', () => { U.$('printReport').innerHTML = ''; });
  }

  /* ---- print report: assembled fresh from the last run, story order ---- */
  function assumptionsHTML(S) {
    const kv = (k, v) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`;
    const R = S.returns, A = S.assumptions;
    const stratLines = Object.keys(S.strategies).filter((id) => S.strategies[id].enabled).map((id) => {
      const p = S.strategies[id];
      const parts = Object.entries(p).filter(([k]) => k !== 'enabled')
        .map(([k, v]) => `${k}: ${typeof v === 'number' && v >= 10000 ? U.money(v) : v}`).join(' · ');
      return kv(DFI.strategies[id].label, parts);
    }).join('');
    return `
      ${kv('Filing status', S.profile.filingStatus.toUpperCase())}
      ${kv('W-2 income', `${U.fullMoney(S.profile.w2Income)} through ${S.profile.w2EndYear}`)}
      ${kv('Annual spending', U.fullMoney(S.spending.annual))}
      ${kv('Horizon', `${A.horizonYears} years from ${A.startYear}`)}
      ${kv('Expected returns', `cash ${R.cash}% · diversified ${R.brokerage}% · concentrated ${R.concentrated}% · illiquid ${R.illiquid}% · retirement ${R.retirement}% · 529 ${R.child529}%`)}
      ${kv('Target concentration', `${S.targets.concentrationPct}% of portfolio`)}
      ${kv('Estate', `${U.money(A.estateExemption)} exemption indexed ${A.exemptionGrowthPct}%/yr · ${A.estateTaxRate}% rate · ${A.heirOrdinaryRate}% IRD rate on pre-tax`)}
      ${S.mc.enabled ? kv('Monte Carlo', `${S.mc.trials} trials · ${S.mc.equityVol}% market vol · +${S.mc.stockVol}% single-stock vol`) : ''}
      ${stratLines}`;
  }

  function buildPrintReport() {
    if (!lastRun) return;
    const { S, plan } = lastRun;
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const section = (title, html) => `<section class="prpt-section"><h2 class="prpt-h2">${title}</h2>${html}</section>`;
    U.$('printReport').innerHTML = `
      <div class="prpt-head">
        <img src="assets/dfi_logo.png" alt="DiversiFi Capital">
        <div><div class="prpt-title">Multi-Strategy Wealth Illustration</div>
        <div class="prpt-sub">Prepared for ${U.esc(S.profile.clientName)} · ${date}</div></div>
      </div>
      <div class="prpt-kpis">${U.$('kpis').innerHTML}</div>
      ${section('Outcomes — three paths', U.$('view-results').innerHTML)}
      ${section('Current vs target allocation', U.$('view-allocation').innerHTML)}
      ${section('Asset bucketing', U.$('view-buckets').innerHTML)}
      ${section('Strategy detail', DFI.ui.strategyPanels.renderAllPanelsHTML(S, plan))}
      ${section('Tax picture', U.$('view-tax').innerHTML)}
      ${section('Assumptions', `<div class="prpt-assump">${assumptionsHTML(S)}</div>`)}
      <div class="prpt-disc">For illustrative and educational purposes only. Simplified models with editable assumptions —
        not investment, tax, or legal advice. Tax figures use 2026 federal and California brackets. Consult your advisors
        before acting. © DiversiFi Capital · ${date}</div>`;
    // Year by year (collapsed in present mode) still prints in full; other
    // collapsibles (e.g. the 40-vintage GRAT illustration) stay closed/hidden — see CSS.
    U.$('printReport').querySelectorAll('details.disclosure').forEach((d) => { d.open = true; });
  }

  /* ---- console self-test ---- */
  function selfTest() {
    const T = DFI.tax, results = [];
    const ok = (name, cond, detail = '') => { results.push({ name, pass: !!cond, detail }); return cond; };

    // fed bracket boundary: MFJ $100,800 taxable → 10%·24,800 + 12%·76,000
    ok('fedTax MFJ 100800', Math.abs(T.fedTax(100800, 'mfj') - (24800 * .10 + (100800 - 24800) * .12)) < 1,
      T.fedTax(100800, 'mfj'));
    // CA boundary: MFJ 52,528 → 1%·22,158 + 2%·(52,528−22,158)
    ok('caTax MFJ 52528', Math.abs(T.caTax(52528, 'mfj') - (22158 * .01 + (52528 - 22158) * .02)) < 1,
      T.caTax(52528, 'mfj'));
    // stacking symmetry: stack(a,b) + stack(a+b,c) == stack(a,b+c)
    const s1 = T.ordinaryStack(200000, 100000, 'mfj').total + T.ordinaryStack(300000, 50000, 'mfj').total;
    const s2 = T.ordinaryStack(200000, 150000, 'mfj').total;
    ok('ordinaryStack additive', Math.abs(s1 - s2) < 1, `${s1} vs ${s2}`);
    // loss netting
    const n = T.netCapGain(100, 40, 30);
    ok('netCapGain', n.taxableGain === 30 && n.newCarryforward === 0, JSON.stringify(n));

    // baseline closed form: single account, no flows, no taxes
    const S0 = DFI.state.demo();
    S0.profile.w2Income = 0; S0.profile.otherIncome = 0; S0.spending.annual = 0;
    S0.cashFlows = [];
    S0.assets = {
      cash: { value: 0 }, brokerage: { value: 1000000, basis: 1000000 },
      concentrated: [], illiquid: { value: 0, basis: 0 },
      pretax: { value: 0 }, roth: { value: 0 }, child529: { value: 0 },
    };
    S0.returns.brokerage = 7; S0.assumptions.horizonYears = 10;
    const r0 = DFI.projection.run(S0, []);
    const expect = 1000000 * Math.pow(1.07, 10);
    ok('baseline V(1+g)^N', Math.abs(r0.summary.netWorth - expect) < 1,
      `${r0.summary.netWorth} vs ${expect}`);

    // all-disabled plan identical to baseline
    const S1 = DFI.state.demo();
    const b1 = DFI.projection.run(S1, []);
    const p1 = DFI.projection.run(S1, []);
    ok('two baseline runs identical', JSON.stringify(b1.rows) === JSON.stringify(p1.rows));

    // GRAT payment schedule matches the spreadsheet: C=$1.925M, r=4%
    // → yr-1 payment $1,051,050, yr-2 payment $950,950
    const pays = DFI.strategies.grat.payments(1925000, 0.04, 2);
    ok('GRAT payments match sheet', Math.abs(pays[0] - 1051050) < 1 && Math.abs(pays[1] - 950950) < 1,
      pays.map(Math.round).join(', '));
    // GRAT #1 anchor from the sheet: 9.70%/4.60% returns, $2,750 fee → $152,978 to heirs.
    // The sheet displays returns rounded to 2dp (true #1 rate is 9.7046%), so
    // replication from displayed inputs is exact to ~0.1% per vintage / ~3.5% in total.
    const sheet = DFI.strategies.grat.spreadsheetIllustration(1925000, 0.04, 2750);
    ok('GRAT sheet vintage #1 ≈ $152,978', Math.abs(sheet.rows[0].remainder - 152978) < 200,
      Math.round(sheet.rows[0].remainder));
    ok('GRAT sheet total ≈ $21.4M (±3.5%)', Math.abs(sheet.totalPassed - 21408749) / 21408749 < 0.035,
      Math.round(sheet.totalPassed));

    // CRT remainder factor: 5% payout, 20-yr term → (0.95)^20 ≈ 35.85% (passes 10% test)
    const crf = DFI.strategies.crt.remainderFactor(0.05, 20);
    ok('CRT remainder factor', Math.abs(crf - 0.358486) < 0.0001, crf);

    // Monte Carlo determinism: same seed → identical medians
    const Smc = DFI.state.demo();
    Smc.assumptions.horizonYears = 10;
    const mc1 = DFI.projection.monteCarlo(Smc, ['quantinno'], { trials: 40, equityVol: 16, stockVol: 25, seed: 7 });
    const mc2 = DFI.projection.monteCarlo(Smc, ['quantinno'], { trials: 40, equityVol: 16, stockVol: 25, seed: 7 });
    ok('MC deterministic with seed', JSON.stringify(mc1.plan.p50) === JSON.stringify(mc2.plan.p50));
    ok('MC bands ordered p10<p50<p90', mc1.plan.p10[10] < mc1.plan.p50[10] && mc1.plan.p50[10] < mc1.plan.p90[10],
      [mc1.plan.p10[10], mc1.plan.p50[10], mc1.plan.p90[10]].map(Math.round).join(' < '));

    const passed = results.filter((r) => r.pass).length;
    console.table(results);
    console.log(`selfTest: ${passed}/${results.length} passed`);
    return results.every((r) => r.pass);
  }

  function applyPresent() {
    const on = DFI.state.get().ui.present;
    document.body.classList.toggle('present', on);
    const btn = U.$('presentBtn');
    if (btn) { btn.classList.toggle('on', on); btn.textContent = on ? '👁 Present mode: ON' : 'Present mode'; }
  }

  function boot(firstLoad = true) {
    const S = DFI.state.get();
    if (firstLoad) DFI.tips.init();
    applyPresent();
    DFI.ui.inputs.renderProfile(S);
    DFI.ui.inputs.renderStrategies(S);
    syncHorizon();
    refreshScenarioList();
    if (firstLoad) {
      wireActions();
      wireHorizon();
      VIEWS.forEach((v) => U.$(`tab-${v}`).addEventListener('click', () => setView(v)));
      setView('profile');
    }
    recalc();
  }

  document.addEventListener('DOMContentLoaded', () => boot(true));

  DFI.debug = { selfTest, lastRun: () => lastRun };
  return { recalc, setView, boot };
})();
