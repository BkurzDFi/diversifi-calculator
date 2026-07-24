/* ============================================================
   DiversiFi Calculator · ui/allocation — Current vs Target
   resource table (spreadsheet mirror) + donuts, and the Asset
   Bucketing view.
   ============================================================ */
window.DFI = window.DFI || {};
DFI.ui = DFI.ui || {};

DFI.ui.allocation = (function () {
  const U = DFI.util, C = DFI.charts;

  function renderAllocation(S) {
    const a = S.assets;
    const conc = a.concentrated;
    const concTotal = U.sum(conc, (p) => p.value);
    const concBasis = U.sum(conc, (p) => p.basis);
    const total = DFI.state.totalAssets();

    const targetConcTotal = total * (S.targets.concentrationPct / 100);
    const pctSum = U.sum(conc, (p) => p.targetPct) || 100;
    const targetOf = (p) => targetConcTotal * (p.targetPct / pctSum);
    const excess = Math.max(concTotal - targetConcTotal, 0);
    const gainToWork = U.sum(conc, (p) => {
      const tgt = targetOf(p);
      const sell = Math.max(p.value - tgt, 0);
      const ratio = p.value > 0 ? Math.max(p.value - p.basis, 0) / p.value : 0;
      return sell * ratio;
    });

    const row = (label, cur, curBasis, tgt, tgtBasis, note) => `<tr>
      <td class="lbl">${label}</td>
      <td>${U.fullMoney(cur)}</td><td>${curBasis == null ? '—' : U.fullMoney(curBasis)}</td>
      <td>${curBasis == null ? '—' : U.fullMoney(Math.max(cur - curBasis, 0))}</td>
      <td class="div"></td>
      <td>${U.fullMoney(tgt)}</td><td>${tgtBasis == null ? '—' : U.fullMoney(tgtBasis)}</td>
      <td class="note">${note || ''}</td></tr>`;

    const concRows = conc.map((p) => {
      const tgt = targetOf(p);
      return row(`&nbsp;&nbsp;${U.esc(p.ticker)}`, p.value, p.basis, tgt,
        p.value > 0 ? p.basis * Math.min(tgt / p.value, 1) : 0,
        `${p.targetPct.toFixed(2)}% of target`);
    }).join('');

    const targetBrokerage = a.brokerage.value + excess;
    const retirementTotal = a.pretax.value + a.roth.value;

    // Compact rollup — the numbers a client needs at a glance, no cost basis/gain noise.
    const summaryRow = (label, cur, tgt) => `<tr><td class="lbl">${label}</td><td>${U.fullMoney(cur)}</td><td>${U.fullMoney(tgt)}</td></tr>`;
    const summaryTable = `<table class="bd"><thead><tr><th>Asset class</th><th>Current</th><th>Target</th></tr></thead><tbody>
      ${summaryRow('Checking / Savings', a.cash.value, a.cash.value)}
      ${summaryRow('Diversified brokerage', a.brokerage.value, targetBrokerage)}
      ${summaryRow('Concentrated stock', concTotal, targetConcTotal)}
      ${summaryRow('Illiquid / private stock', a.illiquid.value, a.illiquid.value)}
      ${summaryRow('Retirement (pre-tax + Roth)', retirementTotal, retirementTotal)}
      ${summaryRow('Child savings (529)', a.child529.value, a.child529.value)}
      <tr class="sumrow"><td class="lbl">TOTAL</td><td>${U.fullMoney(total)}</td><td>${U.fullMoney(total)}</td></tr>
    </tbody></table>`;

    const donutCur = C.donut([
      { label: 'Cash', value: a.cash.value, color: 'var(--gray)' },
      { label: 'Diversified', value: a.brokerage.value, color: 'var(--green)' },
      { label: 'Concentrated', value: concTotal, color: 'var(--blue)' },
      { label: 'Illiquid', value: a.illiquid.value, color: 'var(--cyan)' },
      { label: 'Retirement', value: a.pretax.value + a.roth.value, color: 'var(--teal)' },
      { label: '529', value: a.child529.value, color: 'var(--bluedk)' },
    ], { centerLabel: U.money(total), centerSub: 'Current' });

    const donutTgt = C.donut([
      { label: 'Cash', value: a.cash.value, color: 'var(--gray)' },
      { label: 'Diversified', value: targetBrokerage, color: 'var(--green)' },
      { label: 'Concentrated', value: targetConcTotal, color: 'var(--blue)' },
      { label: 'Illiquid', value: a.illiquid.value, color: 'var(--cyan)' },
      { label: 'Retirement', value: a.pretax.value + a.roth.value, color: 'var(--teal)' },
      { label: '529', value: a.child529.value, color: 'var(--bluedk)' },
    ], { centerLabel: U.money(total), centerSub: 'Target' });

    U.$('view-allocation').innerHTML = `
      <div class="callout">
        <div><div class="co-lab">Concentrated today</div><div class="co-num">${U.money(concTotal)} <span class="co-sub">${U.pct(concTotal / total)} of portfolio</span></div></div>
        <div><div class="co-lab">Target concentrated (max)</div><div class="co-num">${U.money(targetConcTotal)} <span class="co-sub">${S.targets.concentrationPct}% of portfolio</span></div></div>
        <div><div class="co-lab">To diversify</div><div class="co-num">${U.money(excess)}</div></div>
        <div class="hl"><div class="co-lab">Embedded gain to work off</div><div class="co-num">${U.money(gainToWork)} <span class="co-sub">via Quantinno tax-neutral sales</span></div></div>
      </div>

      <div class="panel"><div class="panel-h">Current Resources vs Target Resource Allocation</div><div class="pad scrollx">
        ${summaryTable}
      </div>
      <details class="disclosure"${S.ui.present ? '' : ' open'}><summary class="panel-h">Show full detail — per-position, cost basis, gain</summary><div class="pad scrollx">
      <table class="bd alloc"><thead>
        <tr><th></th><th colspan="3" class="grp-th">Current</th><th class="div"></th><th colspan="2" class="grp-th">Target</th><th></th></tr>
        <tr><th>Description</th><th>Value</th><th>Est. cost basis</th><th>Gain</th><th class="div"></th><th>Value</th><th>Est. cost basis</th><th>Note</th></tr>
      </thead><tbody>
        ${row('Checking / Savings', a.cash.value, a.cash.value, a.cash.value, a.cash.value)}
        ${row('Diversified Brokerage', a.brokerage.value, a.brokerage.basis, targetBrokerage, targetBrokerage, 'Quantinno solves for cap gains')}
        <tr class="grp-row"><td colspan="8">Concentrated stock</td></tr>
        ${concRows}
        <tr class="subrow"><td class="lbl">Concentrated total</td><td>${U.fullMoney(concTotal)}</td><td>${U.fullMoney(concBasis)}</td><td>${U.fullMoney(concTotal - concBasis)}</td><td class="div"></td><td>${U.fullMoney(targetConcTotal)}</td><td></td><td class="note">Target allocation (max)</td></tr>
        ${row('Illiquid / Private Stock', a.illiquid.value, a.illiquid.basis, a.illiquid.value, a.illiquid.basis, 'Outcome TBD')}
        ${row('Pre-Tax Retirement', a.pretax.value, null, S.strategies.roth.enabled ? 0 : a.pretax.value, null, S.strategies.roth.enabled ? 'Roth conversions' : '')}
        ${row('Roth Retirement', a.roth.value, null, S.strategies.roth.enabled ? a.roth.value + a.pretax.value : a.roth.value, null)}
        ${row('Child Savings', a.child529.value, null, a.child529.value, null, 'Used for college')}
        <tr class="sumrow"><td class="lbl">TOTAL</td><td>${U.fullMoney(total)}</td><td></td><td></td><td class="div"></td><td>${U.fullMoney(total)}</td><td></td><td></td></tr>
      </tbody></table>
      </div></details></div>

      <div class="donuts">
        <div class="panel"><div class="panel-h">Current mix</div><div class="pad ctr">${donutCur}</div></div>
        <div class="panel"><div class="panel-h">Target mix</div><div class="pad ctr">${donutTgt}</div></div>
      </div>`;
  }

  function renderBuckets(S, baseline, plan) {
    const total = DFI.state.totalAssets();
    const B = DFI.buckets.compute(total, S.spending.annual, S.cashFlows, S.buckets, S.assumptions.startYear);

    const horizon = plan.rows[plan.rows.length - 1];
    const Bh = DFI.buckets.compute(horizon.netWorth, S.spending.annual, [], S.buckets, horizon.year);

    const tile = (name, val, note, color, tip) => `<div class="btile" style="--bc:${color}">
      <div class="bt-name">${name}${tip ? DFI.tips.icon(tip) : ''}</div><div class="bt-val">${U.money(val)}</div><div class="bt-note">${note}</div></div>`;

    U.$('view-buckets').innerHTML = `
      <div class="btiles">
        ${tile('FP Goals Bucket', B.fpGoals.funded, 'Upcoming cash-flow needs', 'var(--gray)', 'bucketFP')}
        ${tile('Retirement Income Bucket', B.retirement.funded, `${U.pctRaw(S.buckets.safeRate)} “safe” distribution rate → ${U.money(S.spending.annual)}/yr`, 'var(--teal)', 'bucketRet')}
        ${tile('Buffer Bucket', B.buffer.funded, `${S.buckets.bufferPct}% of retirement bucket — excess in case of bad returns`, 'var(--cyan)', 'bucketBuf')}
        ${tile('Generational Wealth Bucket', B.generational.funded, 'Excess wealth for the plan', 'var(--blue)', 'bucketGen')}
      </div>
      <div class="panel"><div class="panel-h">How assets map into buckets — today (${U.money(total)})</div><div class="pad">
        ${DFI.charts.stackedBar([
          { label: 'FP Goals', value: B.fpGoals.funded, color: 'var(--gray)' },
          { label: 'Retirement Income', value: B.retirement.funded, color: 'var(--teal)' },
          { label: 'Buffer', value: B.buffer.funded, color: 'var(--cyan)' },
          { label: 'Generational', value: B.generational.funded, color: 'var(--blue)' },
        ])}
        ${B.shortfall > 0 ? `<div class="warn">⚠ Assets fall ${U.money(B.shortfall)} short of fully funding the first three buckets.</div>` : ''}
      </div></div>
      <div class="panel"><div class="panel-h">Buckets at horizon (${horizon.year}, with strategies — ${U.money(horizon.netWorth)})</div><div class="pad">
        ${DFI.charts.stackedBar([
          { label: 'FP Goals', value: Bh.fpGoals.funded, color: 'var(--gray)' },
          { label: 'Retirement Income', value: Bh.retirement.funded, color: 'var(--teal)' },
          { label: 'Buffer', value: Bh.buffer.funded, color: 'var(--cyan)' },
          { label: 'Generational', value: Bh.generational.funded, color: 'var(--blue)' },
        ])}
        <div class="help">Generational bucket growth is the clearest read on long-term strategy benefit: baseline ${U.money(baseline.summary.netWorth)} vs plan ${U.money(plan.summary.netWorth)} total wealth at horizon.</div>
      </div></div>
      <div class="panel"><div class="panel-h">Bucket settings</div><div class="pad two" id="bucketSettings">
        <div class="fld"><label class="l">“Safe” distribution rate${DFI.tips.icon('bkSafeRate')}</label>
          <div class="suf"><input type="number" step="0.1" data-num="buckets.safeRate" value="${S.buckets.safeRate}"><span class="u">%</span></div></div>
        <div class="fld"><label class="l">Buffer (% of retirement bucket)${DFI.tips.icon('bkBuffer')}</label>
          <div class="suf"><input type="number" step="5" data-num="buckets.bufferPct" value="${S.buckets.bufferPct}"><span class="u">%</span></div></div>
      </div></div>`;

    U.$('bucketSettings').querySelectorAll('[data-num]').forEach((el) => {
      el.addEventListener('change', () => {
        const keys = el.dataset.num.split('.');
        S[keys[0]][keys[1]] = Number(el.value) || 0;
        DFI.state.save(); DFI.main.recalc();
      });
    });
  }

  return { renderAllocation, renderBuckets };
})();
