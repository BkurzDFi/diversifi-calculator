/* ============================================================
   DiversiFi Calculator · ui/strategyPanels — per-strategy
   detail sub-tabs (mechanics, sizing, and headline benefit).
   ============================================================ */
window.DFI = window.DFI || {};
DFI.ui = DFI.ui || {};

DFI.ui.strategyPanels = (function () {
  const U = DFI.util;
  let activeDetail = null;

  function statTiles(items) {
    return `<div class="minis">` + items.map((i) =>
      `<div class="mini"><div class="m-lab">${i.label}</div><div class="m-val">${i.value}</div>${i.sub ? `<div class="m-sub">${i.sub}</div>` : ''}</div>`).join('') + `</div>`;
  }

  function quantinnoPanel(d, S) {
    const matrixRows = d.matrix.map((r) =>
      `<tr><td class="lbl">${r.structure}</td>` + r.cells.map((c) =>
        `<td>${isFinite(c.years) ? c.years.toFixed(1) : '—'}</td>`).join('') + `</tr>`).join('');
    return `
      ${statTiles([
        { label: 'Exchange amount', value: U.money(d.exchangeAlloc), sub: 'Managed concentrated stock' },
        { label: 'Overlay amount', value: U.money(d.overlayAlloc), sub: 'Existing assets as collateral' },
        { label: 'Tax savings unlocked', value: U.money(d.taxSavingsUnlocked), sub: `via ${U.money(d.gainsOffsetToDate)} gains sold tax-neutrally` },
        { label: 'Years to diversify', value: U.yearsFmt(d.yearsToDiversify), sub: 'at the current harvest rate' },
        { label: 'Family value preserved', value: U.money(d.familyValuePreserved), sub: 'moved to diversified exposure without tax drag' },
        { label: 'Est. annual losses', value: U.money(d.annualLosses), sub: `${S.strategies.quantinno.lossRate}% harvest rate` },
      ])}
      <div class="panel"><div class="panel-h">Est. years to full diversification — by structure &amp; cost basis</div><div class="pad scrollx">
        <table class="bd"><thead><tr><th>Structure</th><th>0% basis</th><th>25%</th><th>50%</th><th>75%</th></tr></thead>
        <tbody>${matrixRows}</tbody></table>
        <div class="help">How it works: the long/short extension constantly realizes losses on the short book while tracking the benchmark. Each dollar of harvested loss unlocks tax savings and lets embedded gain be sold tax-neutrally, keeping more capital in the family and compounding longer. Lower cost basis = more gain per dollar sold = more years. Illustrative — not Quantinno performance data.</div>
      </div></div>`;
  }

  function gratPanel(d, S) {
    const g = S.strategies.grat;
    const engineRows = d.matured.map((v, i) =>
      `<tr><td class="lbl">Vintage ${i + 1}</td><td>${v.startYear}</td><td>${U.fullMoney(v.C)}</td>` +
      `<td>${v.returns.map((r) => U.pctRaw(r * 100, 1)).join(' / ')}</td>` +
      `<td>${U.fullMoney(v.remainder)}</td></tr>`).join('');
    const sheetRows = d.sheet.rows.map((v) =>
      `<tr><td class="lbl">GRAT #${v.n}</td><td>${U.fullMoney(v.C)}</td>` +
      `<td>${U.pctRaw(v.r1 * 100, 2)}</td><td>${v.r2 === null ? 'In progress' : U.pctRaw(v.r2 * 100, 2)}</td>` +
      `<td>${U.fullMoney(v.A1)}</td><td>${v.inProgress ? 'In progress' : (v.remainder > 0 ? U.fullMoney(v.remainder) : '—')}</td></tr>`).join('');
    return `
      ${statTiles([
        { label: 'Amount deployed', value: U.money(g.totalDeploy), sub: `${U.money(d.quarterly)}/quarter over ${g.termYears} yrs, then rolling` },
        { label: 'Total contributed', value: U.money(d.contributedTotal), sub: `${U.money(d.recycledTotal)} recycled from annuities` },
        { label: 'Passed to heirs', value: U.money(d.passedToHeirs), sub: `${d.matured.length} matured + ${d.liveVintages} live vintages` },
        { label: 'Heirs pool at horizon', value: U.money(d.poolAtHorizon), sub: 'with growth, outside the estate' },
        { label: 'Est. estate taxes saved', value: U.money(d.poolAtHorizon * d.estateTaxRate), sub: `${U.pct(d.estateTaxRate, 0)} estate tax rate` },
        { label: 'Admin fees to date', value: U.money(d.feesToDate) },
      ])}
      <div class="panel"><div class="panel-h">Plan projection — annualized vintages (${g.returnMode === 'fixed' ? g.fixedReturn + '% fixed return' : 'historical sequence'})</div><div class="pad scrollx">
        <table class="bd"><thead><tr><th>Vintage</th><th>Start</th><th>Contribution</th><th>Returns by year</th><th>Passed to heirs</th></tr></thead>
        <tbody>${engineRows || '<tr><td colspan="5" class="note">No vintages matured yet within the horizon.</td></tr>'}</tbody></table>
        <div class="help">Each vintage is a zeroed-out GRAT: annuity payments return your principal plus the ${g.rate7520}% §7520 hurdle; growth above the hurdle passes to heirs with no gift or estate tax. Failed vintages (flat/down years) simply return your assets — heads you win, tails you break even.</div>
      </div></div>
      <div class="panel"><div class="panel-h">Historical illustration — 40 quarterly vintages, 2015–2024 market sequence (as in the planning spreadsheet)</div><div class="pad scrollx">
        <div class="minis">
          <div class="mini"><div class="m-lab">Total contributed</div><div class="m-val">${U.money(d.sheet.totalContrib)}</div></div>
          <div class="mini"><div class="m-lab">Historical est. pass to heirs (10 yr)</div><div class="m-val">${U.money(d.sheet.totalPassed)}</div></div>
          <div class="mini"><div class="m-lab">Est. taxes saved</div><div class="m-val">${U.money(d.sheet.totalPassed * d.estateTaxRate)}</div><div class="m-sub">${U.pct(d.estateTaxRate, 0)} estate tax if no GRATs</div></div>
        </div>
        <details><summary class="note" style="cursor:pointer">Show all 40 vintages</summary>
        <table class="bd"><thead><tr><th>Vintage</th><th>Contribution</th><th>Yr-1 return</th><th>Yr-2 return</th><th>Yr-1 annuity</th><th>Passed to heirs</th></tr></thead>
        <tbody>${sheetRows}</tbody></table></details>
        <div class="help">Volatile markets are what make GRATs powerful: big up-years lock in large remainders while down-years cost nothing. A smooth fixed-rate projection (above) will understate this asymmetry.</div>
      </div></div>`;
  }

  function cachePanel(d, S) {
    const c = S.strategies.cache;
    return `
      ${statTiles([
        { label: 'Contributed in-kind', value: U.money(d.contributed), sub: 'No sale — no tax event' },
        { label: 'Gain deferred', value: U.money(d.deferredGain), sub: `≈ ${U.money(d.taxIfSoldToday)} tax if sold today` },
        { label: 'Lockup ends', value: d.lockupEnds, sub: `${c.lockupYears}-year hold` },
        { label: 'Fee drag', value: U.pctRaw(c.feeRate, 2) + '/yr' },
        { label: 'Exit assumption', value: c.exit === 'stepUp' ? 'Hold to step-up' : 'Sell at horizon', sub: c.exit === 'stepUp' ? 'Deferred gain never taxed' : 'LTCG due at horizon' },
      ])}
      <div class="panel"><div class="panel-h">Timeline</div><div class="pad">
        <div class="timeline">
          <div class="tl-step"><b>Today</b>Contribute concentrated shares in-kind; receive diversified fund units at carryover basis.</div>
          <div class="tl-step"><b>Years 1–${c.lockupYears}</b>Locked up. The basket grows diversified; the embedded gain compounds untaxed.</div>
          <div class="tl-step"><b>Year ${c.lockupYears}+</b>Redeem a diversified basket of stocks. Sell as needed, hold, or hold to step-up.</div>
        </div>
        <div class="help">The benefit vs selling outright: the ${U.money(d.taxIfSoldToday)} that would have gone to taxes stays invested and compounds for the full horizon — plus single-stock risk is removed immediately.</div>
      </div></div>`;
  }

  function crtPanel(d, S) {
    const c = S.strategies.crt;
    return `
      ${d.passes10pct ? '' : `<div class="warn">⚠ Fails the 10% remainder test (§664(d)(2)(D)): PV of charity's remainder is ${U.pct(d.factor)} of the gift. Shorten the term or lower the payout rate.</div>`}
      ${statTiles([
        { label: 'Contributed', value: U.money(d.contributed), sub: 'Appreciated stock, in-kind' },
        { label: 'Gain avoided at sale', value: U.money(d.avoidedGain), sub: `≈ ${U.money(d.taxAvoided)} tax the trust never pays` },
        { label: 'Charitable deduction', value: U.money(d.deduction), sub: `(1 − ${U.pctRaw(d.payoutRate * 100)})^${d.termYears} = ${U.pct(d.factor)} of gift · 30% AGI cap` },
        { label: 'Income to date', value: U.money(d.payoutsToDate), sub: `${U.pctRaw(c.payoutRate)} unitrust payout` },
        { label: 'To charity at term', value: d.toCharity > 0 ? U.money(d.toCharity) : `Year ${S.assumptions.startYear + c.termYears}`, sub: d.toCharity > 0 ? 'Remainder passed' : 'Projected term end' },
      ])}
      <div class="panel"><div class="panel-h">Payout character (WIFO tiers)</div><div class="pad">
        ${DFI.charts.stackedBar([
          { label: 'Ordinary income', value: d.ordinaryToDate, color: 'var(--amber)' },
          { label: 'Capital gains', value: d.capgainToDate, color: 'var(--teal)' },
          { label: 'Tax-free corpus', value: d.corpusToDate, color: 'var(--green)' },
        ])}
        <div class="help">Distributions carry out the worst-taxed income first: trust yield (${U.pctRaw(c.yieldPct)}/yr) as ordinary income, then the contributed + realized gains as LTCG, and only then untaxed corpus.</div>
      </div></div>
      <div class="panel"><div class="panel-h">How it works</div><div class="pad">
        <div class="timeline">
          <div class="tl-step"><b>Contribute</b>Appreciated stock goes into the trust; you deduct the PV of charity's remainder.</div>
          <div class="tl-step"><b>Trust sells tax-free</b>Full pre-tax value is reinvested diversified — nothing lost to capital gains at sale.</div>
          <div class="tl-step"><b>Income for ${c.termYears} years</b>The trust pays you ${U.pctRaw(c.payoutRate)} of its balance annually, taxed by tier.</div>
          <div class="tl-step"><b>Remainder to charity</b>Whatever remains at term passes to your chosen charity.</div>
        </div>
        <div class="help">Deduction uses the annual-payout approximation (1 − payout)^term rather than the full IRS §7520 payout-sequence tables; single-life CRTs need actuarial factors.</div>
      </div></div>`;
  }

  function rothPanel(d, S) {
    const rows = d.ladder.map((l) =>
      `<tr><td class="lbl">${l.year}</td><td>${U.fullMoney(l.amount)}</td><td>${U.pct(l.rate)}</td><td>${U.fullMoney(l.tax)}</td></tr>`).join('');
    return `
      ${statTiles([
        { label: 'Total converted', value: U.money(d.convertedToDate), sub: `across ${d.ladder.length} years` },
        { label: 'Conversion tax paid', value: U.money(d.taxPaidToDate), sub: 'from taxable assets' },
        { label: 'Blended rate paid', value: d.convertedToDate > 0 ? U.pct(d.taxPaidToDate / d.convertedToDate) : '—', sub: `vs ${U.pct(d.heirRate, 0)} heirs would pay on pre-tax (IRD)` },
      ])}
      <div class="panel"><div class="panel-h">Conversion ladder</div><div class="pad scrollx">
        <table class="bd"><thead><tr><th>Year</th><th>Converted</th><th>Marginal rate</th><th>Tax paid</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="4" class="note">No bracket room within the horizon — conversions wait for W-2 income to stop (${S.profile.w2EndYear}).</td></tr>`}</tbody></table>
        <div class="help">Converting at a known rate below the rate heirs would owe on inherited pre-tax dollars locks in the spread — and Roth growth is tax-free forever after.</div>
      </div></div>`;
  }

  const PANELS = { quantinno: quantinnoPanel, grat: gratPanel, cache: cachePanel, crt: crtPanel, roth: rothPanel };

  // One client-framing analogy per strategy — how to explain the mechanism,
  // not just what the numbers show. This tab is the one advisors use live
  // to walk a client through "how it works," so it gets its own talk track.
  const STRAT_TALK = {
    quantinno: `Client framing: the short book realizes losses like an insurance policy pays claims — those losses are what let concentrated stock be sold without a tax bill, not a separate "bet."`,
    grat: `Client framing: a GRAT is a bet against the IRS's own assumed growth rate (the 7520 rate). Beat it, and the excess passes to heirs tax-free; miss it, and the GRAT simply hands everything back as annuity payments — no downside.`,
    cache: `Client framing: think of it as a stock-for-stock trade with other concentrated holders — swapping single-name risk for a diversified basket while the tax bill stays deferred, not forgiven.`,
    crt: `Client framing: this is irrevocable — the trust becomes the owner, sells tax-free, and pays an income stream for the term; the remainder is a genuine gift to charity, not something that comes back.`,
    roth: `Client framing: this only works in years of unusually low income — e.g. right after retirement, before Social Security or RMDs start — so timing matters more than the mechanics.`,
  };

  // All enabled strategy panels as one HTML string (for the print report).
  function renderAllPanelsHTML(S, plan) {
    const enabled = Object.keys(S.strategies).filter((id) => S.strategies[id].enabled && DFI.strategies[id]);
    return enabled.map((id) => {
      const ctx = plan.ctxs[id];
      if (!ctx) return '';
      const d = DFI.strategies[id].detail(ctx, S);
      if (id === 'grat') d.poolAtHorizon = plan.summary.gratPool;
      return `<h3 class="prpt-h3" style="--sc:${DFI.strategies[id].color}">${DFI.strategies[id].label}</h3>` + PANELS[id](d, S);
    }).join('');
  }

  function renderDetail(S, plan) {
    const enabled = Object.keys(S.strategies).filter((id) => S.strategies[id].enabled && DFI.strategies[id]);
    const host = U.$('view-detail');
    if (!enabled.length) {
      host.innerHTML = `<div class="panel"><div class="pad note">No strategies enabled — turn one on in the Strategies tab.</div></div>`;
      return;
    }
    if (!enabled.includes(activeDetail)) activeDetail = enabled[0];

    const tabs = enabled.map((id) =>
      `<button type="button" class="dtab ${id === activeDetail ? 'on' : ''}" data-dtab="${id}" style="--sc:${DFI.strategies[id].color}">${DFI.strategies[id].label}</button>`).join('');

    const ctx = plan.ctxs[activeDetail];
    let body = '';
    if (ctx) {
      const d = DFI.strategies[activeDetail].detail(ctx, S);
      if (activeDetail === 'grat') d.poolAtHorizon = plan.summary.gratPool;
      body = PANELS[activeDetail](d, S);
    }
    host.innerHTML = `<div class="dtabs">${tabs}</div>${U.talkTrack([STRAT_TALK[activeDetail]])}${body}`;

    host.querySelectorAll('[data-dtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDetail = btn.dataset.dtab;
        renderDetail(S, plan);
      });
    });
  }

  return { renderDetail, renderAllPanelsHTML };
})();
