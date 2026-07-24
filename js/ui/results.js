/* ============================================================
   DiversiFi Calculator · ui/results — hero KPI strip, the
   Results view (baseline vs plan chart, benefit attribution,
   year table) and the Tax Picture view.
   ============================================================ */
window.DFI = window.DFI || {};
DFI.ui = DFI.ui || {};

DFI.ui.results = (function () {
  const U = DFI.util, C = DFI.charts;

  function taxesSavedTotal(baseline, plan) {
    const income = baseline.summary.cumTaxes - plan.summary.cumTaxes;
    const estate = baseline.summary.estateTax - plan.summary.estateTax;
    return { income, estate, total: income + estate };
  }

  function renderKPIs(S, baseline, plan) {
    const b = baseline.summary, p = plan.summary;
    const saved = taxesSavedTotal(baseline, plan);
    const H = S.assumptions.horizonYears;
    // Family wealth = client net worth + heirs' trusts (GRAT remainders live
    // outside the estate but are very much part of the family's wealth).
    const famP = p.netWorth + p.gratPool, famB = b.netWorth + b.gratPool;
    const kpi = (label, val, sub, cls = '') =>
      `<div class="kpi ${cls}"><div class="k-lab">${label}</div><div class="k-val">${val}</div><div class="k-sub">${sub}</div></div>`;

    const t = DFI.tips.icon;
    U.$('kpis').innerHTML =
      kpi(`Family wealth · ${H} yrs${t('kpiFamily')}`, U.money(famP), `${U.signedMoney(famP - famB)} vs baseline (incl. heirs' trusts)`, (famP - famB) >= 0 ? 'pos' : 'neg') +
      kpi(`Wealth to heirs${t('kpiHeirs')}`, U.money(p.toHeirs), `${U.signedMoney(p.toHeirs - b.toHeirs)} vs baseline`, (p.toHeirs - b.toHeirs) >= 0 ? 'pos' : 'neg') +
      kpi(`Taxes saved${t('kpiTaxes')}`, U.money(saved.total), `${U.money(saved.income)} income + ${U.money(saved.estate)} estate`, saved.total >= 0 ? 'pos' : 'neg') +
      kpi(`Concentration${t('kpiConcentration')}`, U.pct(plan.rows[plan.rows.length - 1].concentrationPct, 0), `vs ${U.pct(baseline.rows[baseline.rows.length - 1].concentrationPct, 0)} baseline`, 'pos') +
      (p.charity > 0 ? kpi(`To charity${t('kpiCharity')}`, U.money(p.charity), 'CRT remainder', 'char') : '');
  }

  function mcSection(S, mc) {
    const cfg = S.mc;
    const controls = `
      <div class="mc-controls">
        <label class="mc-toggle"><input type="checkbox" id="mcEnabled" ${cfg.enabled ? 'checked' : ''}> Show uncertainty bands (Monte Carlo)</label>${DFI.tips.icon('mcToggle')}
        ${cfg.enabled ? `
        <span class="mc-fld advisor-only">Trials${DFI.tips.icon('mcTrials')} <input type="number" step="50" id="mcTrials" value="${cfg.trials}"></span>
        <span class="mc-fld advisor-only">Market vol${DFI.tips.icon('mcVol')} <input type="number" step="1" id="mcVol" value="${cfg.equityVol}">%</span>
        <span class="mc-fld advisor-only">Single-stock extra vol${DFI.tips.icon('mcStockVol')} <input type="number" step="1" id="mcStockVol" value="${cfg.stockVol}">%</span>` : ''}
      </div>`;
    if (!cfg.enabled || !mc) {
      return `<div class="panel"><div class="panel-h">Range of outcomes</div><div class="pad">${controls}
        <div class="help">Runs hundreds of market scenarios (same random draws for both paths) to show the 10th–90th percentile range — including single-stock risk on the concentrated positions, which a straight-line projection hides.</div>
      </div></div>`;
    }
    const H = S.assumptions.horizonYears;
    const years = Array.from({ length: H + 1 }, (_, i) => S.assumptions.startYear + i);
    const toXY = (arr) => arr.map((y, i) => ({ x: years[i], y }));
    const bandChart = C.lineChart([
      { name: 'Hold', color: 'var(--gray)', dashed: true, values: toXY(mc.hold.p50), band: { upper: toXY(mc.hold.p90), lower: toXY(mc.hold.p10) } },
      { name: 'With strategies', color: 'var(--blue)', values: toXY(mc.plan.p50), band: { upper: toXY(mc.plan.p90), lower: toXY(mc.plan.p10) } },
    ], { height: 320 });
    const h = mc.heirs;
    return `<div class="panel"><div class="panel-h">Range of outcomes — ${mc.trials} market scenarios (shaded: 10th–90th percentile, family wealth)</div><div class="pad">
      ${controls}
      ${bandChart}
      <div class="minis" style="margin-top:14px">
        <div class="mini"><div class="m-lab">Bad market (P10) — wealth to heirs</div><div class="m-val">${U.money(h.plan.p10)}</div><div class="m-sub">vs ${U.money(h.hold.p10)} holding</div></div>
        <div class="mini"><div class="m-lab">Median — wealth to heirs</div><div class="m-val">${U.money(h.plan.p50)}</div><div class="m-sub">vs ${U.money(h.hold.p50)} holding</div></div>
        <div class="mini"><div class="m-lab">Strong market (P90) — wealth to heirs</div><div class="m-val">${U.money(h.plan.p90)}</div><div class="m-sub">vs ${U.money(h.hold.p90)} holding</div></div>
        <div class="mini"><div class="m-lab">Plan delivers more to heirs</div><div class="m-val">${U.pct(mc.probPlanWins, 0)}</div><div class="m-sub">of scenarios, same market draw</div></div>
      </div>
      <div class="help">Concentrated positions carry ${S.mc.stockVol}% extra single-stock volatility on top of ${S.mc.equityVol}% market volatility — diversifying narrows the downside; GRAT remainders capture the upside years.</div>
    </div></div>`;
  }

  function wireMc(S) {
    const en = U.$('mcEnabled');
    if (en) en.addEventListener('change', () => { S.mc.enabled = en.checked; DFI.state.save(); DFI.main.recalc(); });
    [['mcTrials', 'trials'], ['mcVol', 'equityVol'], ['mcStockVol', 'stockVol']].forEach(([id, key]) => {
      const el = U.$(id);
      if (el) el.addEventListener('change', () => { S.mc[key] = Number(el.value) || S.mc[key]; DFI.state.save(); DFI.main.recalc(); });
    });
  }

  const SHORT_NAMES = { quantinno: 'Quantinno', grat: 'GRATs', cache: 'Cache', crt: 'CRT', roth: 'Roth' };

  // Saved scenarios, each re-run through the engine, side by side with today's inputs.
  function compareSection(S, baseline, plan) {
    const list = DFI.state.scenarios();
    if (!list.length) return '';
    const metric = (b, p) => ({
      family: p.summary.netWorth + p.summary.gratPool,
      heirs: p.summary.toHeirs,
      heirsDelta: p.summary.toHeirs - b.summary.toHeirs,
      saved: (b.summary.cumTaxes - p.summary.cumTaxes) + (b.summary.estateTax - p.summary.estateTax),
    });
    const rows = [];
    for (const sc of list) {
      const st = DFI.state.materialize(sc.state);
      const enabled = Object.keys(st.strategies).filter((id) => st.strategies[id].enabled && DFI.strategies[id]);
      const b = DFI.projection.run(st, []);
      const p = DFI.projection.run(st, enabled);
      const m = metric(b, p);
      rows.push(`<tr>
        <td class="lbl">${U.esc(sc.name)}</td>
        <td class="note">${enabled.map((id) => SHORT_NAMES[id] || id).join(', ') || '—'}</td>
        <td>${st.assumptions.horizonYears} yr</td>
        <td>${U.money(m.family)}</td><td>${U.money(m.heirs)}</td>
        <td class="${m.heirsDelta >= 0 ? 'pos' : 'neg'}">${U.signedMoney(m.heirsDelta)}</td>
        <td>${U.money(m.saved)}</td>
        <td class="ctr noprint"><button type="button" class="add" data-scload="${U.esc(sc.name)}">Load</button>
        <button type="button" class="rm" data-scdel="${U.esc(sc.name)}" title="Delete">×</button></td></tr>`);
    }
    const cur = Object.keys(S.strategies).filter((id) => S.strategies[id].enabled && DFI.strategies[id]);
    rows.push(`<tr class="subrow">
      <td class="lbl">Current inputs</td>
      <td class="note">${cur.map((id) => SHORT_NAMES[id] || id).join(', ') || '—'}</td>
      <td>${S.assumptions.horizonYears} yr</td>
      <td>${U.money(plan.summary.netWorth + plan.summary.gratPool)}</td>
      <td>${U.money(plan.summary.toHeirs)}</td>
      <td class="pos">${U.signedMoney(plan.summary.toHeirs - baseline.summary.toHeirs)}</td>
      <td>${U.money(taxesSavedTotal(baseline, plan).total)}</td><td class="noprint"></td></tr>`);
    return `<div class="panel"><div class="panel-h">Saved scenarios — side by side</div><div class="pad scrollx">
      <table class="bd"><thead><tr><th>Scenario</th><th>Strategies</th><th>Horizon</th><th>Family wealth</th><th>Wealth to heirs</th><th>Δ vs its baseline</th><th>Taxes saved</th><th class="noprint"></th></tr></thead>
      <tbody>${rows.join('')}</tbody></table>
      <div class="help">Each row re-runs the engine on that scenario's full saved inputs. Save variations (e.g. “GRATs only”, “All five”, “25% target”) from the header to build the comparison.</div>
    </div></div>`;
  }

  function wireCompare(S) {
    document.querySelectorAll('[data-scload]').forEach((btn) => btn.addEventListener('click', () => {
      DFI.state.loadScenario(btn.dataset.scload);
      DFI.main.boot(false);
    }));
    document.querySelectorAll('[data-scdel]').forEach((btn) => btn.addEventListener('click', () => {
      if (!confirm(`Delete scenario “${btn.dataset.scdel}”?`)) return;
      DFI.state.deleteScenario(btn.dataset.scdel);
      DFI.main.boot(false);
    }));
  }

  // Family wealth and wealth-to-heirs can point different directions — that's
  // a real tradeoff (fees/charity/estate-tax positioning), not an app error.
  // Only speak up when the two metrics actually disagree; say nothing when
  // they already agree so the client isn't told to reconcile a non-conflict.
  function reconcileNote(famHold, famPlan, heirsHold, heirsPlan, fees, charity) {
    const famDelta = famPlan - famHold, heirsDelta = heirsPlan - heirsHold;
    if (famDelta === 0 || heirsDelta === 0 || Math.sign(famDelta) === Math.sign(heirsDelta)) return '';
    const familyLeader = famDelta >= 0 ? 'the strategy plan' : 'holding';
    const heirsLeader = heirsDelta >= 0 ? 'the strategy plan' : 'holding';
    const costs = [];
    if (fees > 0) costs.push(`${U.money(fees)} in strategy fees`);
    if (charity > 0) costs.push(`${U.money(charity)} directed to charity`);
    const costText = costs.length ? ` — mostly ${costs.join(' and ')}` : '';
    return `<div class="reconcile"><b>Why these don't match:</b> ${familyLeader} keeps more total wealth in the family during your lifetime, but ${heirsLeader} moves more of it permanently outside the taxable estate${costText} — so more reaches heirs even though the family total is smaller. Neither figure is wrong; they answer different questions: <i>what do we have</i> vs. <i>what gets passed on</i>.</div>`;
  }

  // One synthesized paragraph up top so a client gets the story before the numbers.
  function bottomLine(S, H, b, p, st, saved, famHold, famPlan, concToday, concHorizon) {
    const heirsVsHold = p.toHeirs - b.toHeirs, heirsVsSell = p.toHeirs - st.toHeirs;
    const famDelta = famPlan - famHold;
    const famSentence = famDelta >= 0
      ? `Total family wealth is also higher under the plan, by ${U.money(famDelta)}.`
      : `That comes at a cost of ${U.money(-famDelta)} in total family wealth over that period, mostly strategy fees and value moved outside the estate.`;
    const shortfall = p.shortfallYears.length
      ? ` Watch for a projected cash shortfall in ${p.shortfallYears.join(', ')}.`
      : '';
    return `<div class="decision bottomline"><div class="decision-lab">Bottom line for ${U.esc(S.profile.clientName)}</div>
      <div class="decision-sub" style="font-size:14px;margin-top:6px">Over the next ${H} years, moving from ${U.pct(concToday, 0)} to ${U.pct(concHorizon, 0)} concentrated is projected to pass ${U.money(heirsVsHold)} more to your heirs than holding (${U.money(heirsVsSell)} more than selling outright today), while saving ${U.money(saved.total)} in taxes. ${famSentence}${shortfall}</div>
    </div>`;
  }

  // Advisor-only prep notes, keyed to what's actually true of this run —
  // things worth getting ahead of before the client asks.
  function resultsTalkTrack(famHold, famPlan, b, p, mc, hasReconcile) {
    const bullets = [];
    bullets.push(`Open with the Bottom Line paragraph above — it's written to be read aloud.`);
    if (hasReconcile) {
      bullets.push(`Family wealth and wealth-to-heirs disagree here — walk through the "Why these don't match" box below the decision readout before the client notices the two numbers pointing different ways.`);
    }
    if (p.shortfallYears.length) {
      bullets.push(`A cash shortfall is flagged in ${p.shortfallYears.join(', ')} — be ready to explain the funding order (cash → brokerage → concentrated → retirement) before this comes up.`);
    }
    if (mc) {
      bullets.push(`Monte Carlo is on — lead with the median outcome, not a single point estimate, if the client fixates on one number.`);
    }
    return U.talkTrack(bullets.slice(0, 3));
  }

  function renderResults(S, baseline, plan, solos, sellToday, mc) {
    const H = S.assumptions.horizonYears;
    const b = baseline.summary, p = plan.summary, st = sellToday.summary;
    const saved = taxesSavedTotal(baseline, plan);
    // Cap-gains bill the outright sale triggers in year 1.
    const sellTaxYr1 = sellToday.rows[1] ? sellToday.rows[1].taxesPaid - baseline.rows[1].taxesPaid : 0;
    const famHold = b.netWorth + b.gratPool;
    const famPlan = p.netWorth + p.gratPool;
    const horizonLead = famHold >= famPlan ? famHold - famPlan : famPlan - famHold;
    const horizonLeader = famHold >= famPlan ? 'Hold (do nothing)' : 'With strategies';
    const horizonVerdict = famHold >= famPlan
      ? `Under these assumptions, holding is ahead by ${U.money(horizonLead)} at the horizon. The strategy still reduces concentration and can lower tax friction, but it does not overcome the drag here.`
      : `Under these assumptions, the strategy is ahead by ${U.money(horizonLead)} at the horizon.`;
    const reconcile = reconcileNote(famHold, famPlan, b.toHeirs, p.toHeirs, plan.summary.cumFees, p.charity);

    const chart = C.lineChart([
      { name: 'Hold (do nothing)', color: 'var(--gray)', dashed: true, values: baseline.rows.map((r) => ({ x: r.year, y: r.netWorth + r.gratHeirs })) },
      { name: 'Sell outright today', color: 'var(--amber)', dashed: true, values: sellToday.rows.map((r) => ({ x: r.year, y: r.netWorth + r.gratHeirs })) },
      { name: 'With strategies', color: 'var(--blue)', fill: true, values: plan.rows.map((r) => ({ x: r.year, y: r.netWorth + r.gratHeirs })) },
    ], { height: 310, endLabels: false });
    const chartLegend = `
      <div class="chart-legend">
        <span><i style="background:var(--gray)"></i>Hold (do nothing)</span>
        <span><i style="background:var(--amber)"></i>Sell outright today</span>
        <span><i style="background:var(--blue)"></i>With strategies</span>
      </div>`;

    const concChart = C.lineChart([
      { name: 'Hold', color: 'var(--gray)', dashed: true, values: baseline.rows.map((r) => ({ x: r.year, y: r.concentrationPct * 100 })) },
      { name: 'Sell today', color: 'var(--amber)', dashed: true, values: sellToday.rows.map((r) => ({ x: r.year, y: r.concentrationPct * 100 })) },
      { name: 'With strategies', color: 'var(--teal)', fill: true, values: plan.rows.map((r) => ({ x: r.year, y: r.concentrationPct * 100 })) },
    ], { height: 240, yFmt: (v) => v.toFixed(0) + '%' });

    const cmpRow = (label, f, fmt = U.money, best = 'max') => {
      const vals = [f(baseline), f(sellToday), f(plan)];
      const target = best === 'max' ? Math.max(...vals) : Math.min(...vals);
      return `<tr><td class="lbl">${label}</td>` + vals.map((v) =>
        `<td class="${v === target ? 'pos' : ''}">${fmt(v)}</td>`).join('') + `</tr>`;
    };
    const comparison = `
      <table class="bd"><thead><tr><th>At ${S.assumptions.startYear + H}</th><th>Hold (do nothing)</th><th>Sell outright today</th><th>With strategies</th></tr></thead><tbody>
        ${cmpRow('Family wealth (incl. heirs’ trusts)', (r) => r.summary.netWorth + r.summary.gratPool)}
        ${cmpRow('Wealth to heirs', (r) => r.summary.toHeirs)}
        ${cmpRow('Cumulative income taxes', (r) => r.summary.cumTaxes, U.money, 'min')}
        ${cmpRow('Estate tax at horizon', (r) => r.summary.estateTax, U.money, 'min')}
        ${cmpRow('Concentration at horizon', (r) => r.rows[r.rows.length - 1].concentrationPct * 100, (v) => v.toFixed(0) + '%', 'min')}
      </tbody></table>
      <div class="help">Selling outright reaches the target allocation immediately but triggers ${U.money(sellTaxYr1)} of capital-gains tax in year one — money that stops compounding forever. The strategy plan gets to the same diversification while keeping that capital invested.</div>`;

    // Per-strategy attribution: each strategy run alone vs baseline, framed as
    // family value preserved so charity and heirs' trusts are not treated as a loss.
    const familyBase = b.netWorth + b.gratPool + b.charity;
    const attribution = Object.keys(solos).map((id) => ({
      label: DFI.strategies[id].label,
      value: Math.abs((solos[id].summary.netWorth + solos[id].summary.gratPool + solos[id].summary.charity) - familyBase),
      color: (solos[id].summary.netWorth + solos[id].summary.gratPool + solos[id].summary.charity) >= familyBase
        ? DFI.strategies[id].color
        : 'var(--gray)',
      text: (solos[id].summary.netWorth + solos[id].summary.gratPool + solos[id].summary.charity) >= familyBase
        ? `+${U.money((solos[id].summary.netWorth + solos[id].summary.gratPool + solos[id].summary.charity) - familyBase)}`
        : U.money(Math.abs((solos[id].summary.netWorth + solos[id].summary.gratPool + solos[id].summary.charity) - familyBase)),
      sub: (solos[id].summary.netWorth + solos[id].summary.gratPool + solos[id].summary.charity) >= familyBase
        ? 'family value vs baseline'
        : 'below baseline on heirs-only view',
    }));

    const step = H > 12 ? 5 : 1;
    const tableRows = plan.rows.filter((r, i) => i % step === 0 || i === plan.rows.length - 1).map((r) => {
      const br = baseline.rows[r.index];
      return `<tr${r.shortfall > 1 ? ' class="short"' : ''}>
        <td class="lbl">${r.year}</td>
        <td>${U.fullMoney(br.netWorth)}</td><td>${U.fullMoney(r.netWorth)}</td>
        <td class="${r.netWorth - br.netWorth >= 0 ? 'pos' : 'neg'}">${U.signedMoney(r.netWorth - br.netWorth)}</td>
        <td>${U.fullMoney(r.gratHeirs)}</td>
        <td>${U.fullMoney(br.cumTaxes - r.cumTaxes)}</td>
        <td>${U.pct(r.concentrationPct, 0)}</td></tr>`;
    }).join('');

    const concToday = baseline.rows[0].concentrationPct;
    const concHorizon = plan.rows[plan.rows.length - 1].concentrationPct;

    U.$('view-results').innerHTML = `
      ${resultsTalkTrack(famHold, famPlan, b, p, mc, !!reconcile)}
      ${bottomLine(S, H, b, p, st, saved, famHold, famPlan, concToday, concHorizon)}

      <div class="panel"><div class="panel-h">Family wealth over time — hold vs. sell vs. strategies</div><div class="pad">
        ${chartLegend}
        ${chart}
      </div></div>

      <div class="hero ${p.toHeirs - b.toHeirs >= 0 ? '' : 'neg'}">
        <div class="lab">Strategy benefit over ${H} years — wealth to heirs</div>
        <div class="big">${U.signedMoney(p.toHeirs - b.toHeirs)} <span class="vs">vs holding</span>&nbsp;·&nbsp;${U.signedMoney(p.toHeirs - st.toHeirs)} <span class="vs">vs selling today</span></div>
        <div class="sub">${U.money(saved.total)} total taxes saved (${U.money(saved.income)} income · ${U.money(saved.estate)} estate)${p.charity > 0 ? ` · ${U.money(p.charity)} to charity` : ''}${p.gratPool > 0 ? ` · ${U.money(p.gratPool)} already outside the estate` : ''}</div>
        ${p.shortfallYears.length ? `<div class="pill warnpill">⚠ Cash shortfall in ${p.shortfallYears.join(', ')}</div>` : ''}
      </div>

      <div class="panel"><div class="panel-h">Family wealth at horizon <span class="hnote">current assumptions: ${horizonLeader} leads by ${U.money(horizonLead)}</span></div><div class="pad">
        <div class="decision ${famHold >= famPlan ? 'hold' : 'plan'}">
          <div class="decision-lab">Decision readout</div>
          <div class="decision-big">${horizonLeader} is ahead</div>
          <div class="decision-sub">${horizonVerdict}</div>
        </div>
        ${reconcile}
      </div></div>

      <div class="panel"><div class="panel-h">Hold vs sell vs strategies — at a glance</div><div class="pad scrollx">${comparison}</div></div>

      ${mcSection(S, mc)}

      ${compareSection(S, baseline, plan)}

      <div class="grid2">
        <div class="panel"><div class="panel-h">Benefit attribution — each strategy alone (family value vs baseline)</div><div class="pad">
          ${C.barRows(attribution)}
          <div class="help">This view counts heirs' trusts and charity when relevant, so charitable structures are not penalized for moving value outside the estate. Strategies still interact (shared bracket room, shared assets), so individual bars won't sum exactly to the combined plan.</div>
        </div></div>
        <div class="panel"><div class="panel-h">Single-stock concentration — the risk being retired</div><div class="pad">${concChart}</div></div>
      </div>

      <details class="panel disclosure"${S.ui.present ? '' : ' open'}><summary class="panel-h">Year by year</summary><div class="pad scrollx">
        <table class="bd"><thead><tr><th>Year</th><th>Baseline</th><th>With strategies</th><th>Δ wealth</th><th>Heirs' pool</th><th>Cum. taxes saved</th><th>Concentration</th></tr></thead>
        <tbody>${tableRows}</tbody></table>
      </div></details>`;

    wireMc(S);
    wireCompare(S);
  }

  function renderTax(S, baseline, plan) {
    const rows = plan.rows.map((r) => {
      const combined = r.fedMarginal + r.caMarginal;
      return `<tr>
        <td class="lbl">${r.year}</td>
        <td>${U.fullMoney(r.grossOrdinary)}</td>
        <td>${r.conversionIncome > 0 ? U.fullMoney(r.conversionIncome) : '—'}</td>
        <td>${(r.crtPayout + (r.crtOrdinary || 0) + (r.crtCorpus || 0)) > 0 ? U.fullMoney(r.crtPayout + r.crtOrdinary + r.crtCorpus) : '—'}</td>
        <td>${r.realizedGains > 0 ? U.fullMoney(r.realizedGains) : '—'}</td>
        <td class="pos">${r.harvestedLosses > 0 ? '(' + U.fullMoney(r.harvestedLosses) + ')' : '—'}</td>
        <td>${r.deductionUsed > 0 ? U.fullMoney(r.deductionUsed) : '—'}</td>
        <td>${U.pct(r.fedMarginal, 0)} / ${U.pct(r.caMarginal, 1)}</td>
        <td><div class="rate-bar"><span style="width:${U.clamp(combined * 100 / 0.55 * 100, 0, 100)}%"></span></div></td>
        <td>${U.fullMoney(r.taxesPaid)}</td>
        <td class="mut">${U.fullMoney(baseline.rows[r.index].taxesPaid)}</td>
      </tr>`;
    }).join('');

    U.$('view-tax').innerHTML = `
      <div class="minis">
        <div class="mini"><div class="m-lab">Cumulative taxes — with strategies</div><div class="m-val">${U.money(plan.summary.cumTaxes)}</div></div>
        <div class="mini"><div class="m-lab">Cumulative taxes — baseline</div><div class="m-val">${U.money(baseline.summary.cumTaxes)}</div></div>
        <div class="mini"><div class="m-lab">Income taxes saved</div><div class="m-val">${U.money(baseline.summary.cumTaxes - plan.summary.cumTaxes)}</div></div>
        <div class="mini"><div class="m-lab">Losses harvested</div><div class="m-val">${U.money(plan.summary.cumLosses)}</div></div>
        <div class="mini"><div class="m-lab">Strategy fees paid</div><div class="m-val">${U.money(plan.summary.cumFees)}</div></div>
      </div>
      <details class="panel disclosure"${S.ui.present ? '' : ' open'}><summary class="panel-h">Year-by-year tax picture (with strategies)</summary><div class="pad scrollx">
        <table class="bd taxbd"><thead><tr>
          <th>Year</th><th>Ordinary income</th><th>Roth conv.</th><th>CRT payout</th><th>Realized gains</th><th>Harvested losses</th><th>Deduction used</th><th>Marginal fed / CA</th><th></th><th>Tax paid</th><th>Baseline tax</th>
        </tr></thead><tbody>${rows}</tbody></table>
        <div class="help">2026 federal + California MFJ brackets. Harvested losses offset realized gains dollar-for-dollar (excess carries forward). CA taxes capital gains as ordinary income.</div>
      </div></details>`;
  }

  return { renderKPIs, renderResults, renderTax, taxesSavedTotal };
})();
