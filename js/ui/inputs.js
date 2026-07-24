/* ============================================================
   DiversiFi Calculator · ui/inputs — Client Profile + Strategy
   cards. Inputs are rendered once and write straight into the
   state object; every change triggers DFI.main.recalc().
   ============================================================ */
window.DFI = window.DFI || {};
DFI.ui = DFI.ui || {};

DFI.ui.inputs = (function () {
  const U = DFI.util;

  function setPath(obj, path, val) {
    const keys = path.split('.');
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = val;
  }
  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);
  }

  const moneyVal = (v) => Math.round(v).toLocaleString('en-US');

  function fld(label, inner, help, tip, cls) {
    const info = tip ? DFI.tips.icon(tip) : '';
    return `<div class="fld${cls ? ' ' + cls : ''}"><label class="l">${label}${info}</label>${inner}` +
      (help ? `<div class="help">${help}</div>` : '') + `</div>`;
  }
  function moneyInput(path, v) {
    return `<div class="pre"><span class="sym">$</span><input type="text" inputmode="numeric" data-money="${path}" value="${moneyVal(v)}"></div>`;
  }
  function pctInput(path, v, step = 0.1) {
    return `<div class="suf"><input type="number" step="${step}" data-num="${path}" value="${v}"><span class="u">%</span></div>`;
  }
  function intInput(path, v) {
    return `<input type="number" step="1" data-int="${path}" value="${v}">`;
  }
  function selectInput(path, v, options) {
    return `<select data-str="${path}">` + options.map((o) =>
      `<option value="${o.v}"${String(o.v) === String(v) ? ' selected' : ''}>${o.l}</option>`).join('') + `</select>`;
  }
  function seg(path, v, options) {
    return `<div class="seg" data-seg="${path}">` + options.map((o) =>
      `<button type="button" data-v="${o.v}" class="${String(o.v) === String(v) ? 'on' : ''}">${o.l}</button>`).join('') + `</div>`;
  }

  /* ================= PROFILE SECTION ================= */

  function concRowHTML(p, i) {
    return `<tr data-crow="${i}">
      <td><input type="text" data-cfield="ticker" value="${U.esc(p.ticker)}"></td>
      <td><div class="pre sm"><span class="sym">$</span><input type="text" inputmode="numeric" data-cfield="value" value="${moneyVal(p.value)}"></div></td>
      <td><div class="pre sm"><span class="sym">$</span><input type="text" inputmode="numeric" data-cfield="basis" value="${moneyVal(p.basis)}"></div></td>
      <td class="num gain">${U.money(Math.max(p.value - p.basis, 0))}</td>
      <td class="ctr"><input type="checkbox" data-cfield="managed" ${p.managed ? 'checked' : ''}></td>
      <td><div class="suf sm"><input type="number" step="0.05" data-cfield="targetPct" value="${p.targetPct}"><span class="u">%</span></div></td>
      <td class="ctr"><button type="button" class="rm" data-crm="${i}">×</button></td>
    </tr>`;
  }

  function flowRowHTML(f, i) {
    return `<tr data-frow="${i}">
      <td><input type="text" data-ffield="description" value="${U.esc(f.description)}"></td>
      <td><div class="pre sm"><span class="sym">$</span><input type="text" inputmode="numeric" data-ffield="amount" value="${moneyVal(f.amount)}"></div></td>
      <td><input type="number" step="1" data-ffield="startYear" value="${f.startYear}"></td>
      <td><input type="number" step="1" data-ffield="endYear" value="${f.endYear}"></td>
      <td>${`<select data-ffield="fundFrom"><option value="portfolio"${f.fundFrom === 'portfolio' ? ' selected' : ''}>Portfolio</option><option value="529"${f.fundFrom === '529' ? ' selected' : ''}>529 / Child savings</option></select>`}</td>
      <td class="ctr"><button type="button" class="rm" data-frm="${i}">×</button></td>
    </tr>`;
  }

  let profileStep = 'gather';

  // Data-driven talk-track bullets for the Profile tab — only fires bullets
  // that are actually true of the current inputs.
  function profileTalkTrack(S) {
    const b0 = DFI.projection.run(S, []).rows[0];
    const bullets = [];
    if (b0.concentrationPct >= 0.15) {
      bullets.push(`${U.pct(b0.concentrationPct, 0)} of the portfolio (${U.money(b0.concentrated)}) sits concentrated — that's the reason for this whole conversation, worth naming out loud before you get to inputs.`);
    }
    if (S.cashFlows.length) {
      const first = S.cashFlows[0];
      bullets.push(`Confirm the ${S.cashFlows.length} known cash need${S.cashFlows.length > 1 ? 's' : ''} (e.g. "${U.esc(first.description)}") — these size the liquidity buffer bucket and can change which strategies make sense.`);
    }
    if (S.profile.w2EndYear) {
      bullets.push(`Confirm the ${S.profile.w2EndYear} retirement year and $${Math.round(S.spending.annual / 1000)}K spending number now — every downstream cash-need timeline depends on them.`);
    }
    return U.talkTrack(bullets.slice(0, 3));
  }

  function renderProfile(S) {
    const a = S.assets, R = S.returns, A = S.assumptions;
    U.$('view-profile').innerHTML = `
    ${profileTalkTrack(S)}
    <div class="wizard">
      <button type="button" class="pill" data-pstep="gather"><span class="n">1</span> Gather client data</button>
      <button type="button" class="pill advisor-only" data-pstep="assumptions"><span class="n">2</span> Advisor assumptions</button>
    </div>

    <div class="pstep" data-pstepc="gather">
      <div class="grid2">
      <div class="panel wide"><div class="panel-h">Client &amp; Income <span class="hnote">what you gather from the client</span></div><div class="pad"><div class="two">
        ${fld('Client name', `<input type="text" data-str="profile.clientName" value="${U.esc(S.profile.clientName)}">`, '', 'clientName')}
        ${fld('Filing status', seg('profile.filingStatus', S.profile.filingStatus, [{ v: 'mfj', l: 'Married filing jointly' }, { v: 'single', l: 'Single' }]), '', 'filingStatus')}
        ${fld('W-2 income <span class="sub">(annual)</span>', moneyInput('profile.w2Income', S.profile.w2Income), '', 'w2Income')}
        ${fld('W-2 income ends after <span class="sub">(retirement year)</span>', intInput('profile.w2EndYear', S.profile.w2EndYear), '', 'w2EndYear')}
        ${fld('Other ordinary income', moneyInput('profile.otherIncome', S.profile.otherIncome), '', 'otherIncome')}
        ${fld('Annual household spending', moneyInput('spending.annual', S.spending.annual),
          'While W-2 income runs, spending is covered from income; afterwards it is funded from the portfolio (this drives the Retirement Income bucket).', 'spendingAnnual')}
      </div></div></div>

      <div class="panel wide"><div class="panel-h">Assets</div><div class="pad">
        <div class="four">
          ${fld('Checking / savings', moneyInput('assets.cash.value', a.cash.value), '', 'assetCash')}
          ${fld('Diversified brokerage', moneyInput('assets.brokerage.value', a.brokerage.value), '', 'assetBrokerage')}
          ${fld('Brokerage cost basis', moneyInput('assets.brokerage.basis', a.brokerage.basis), '', 'assetBrokerageBasis')}
          ${fld('Illiquid / private stock', moneyInput('assets.illiquid.value', a.illiquid.value), '', 'assetIlliquid')}
          ${fld('Illiquid cost basis', moneyInput('assets.illiquid.basis', a.illiquid.basis), '', 'assetIlliquidBasis')}
          ${fld('Pre-tax retirement', moneyInput('assets.pretax.value', a.pretax.value), '', 'assetPretax')}
          ${fld('Roth retirement', moneyInput('assets.roth.value', a.roth.value), '', 'assetRoth')}
          ${fld('Child savings (529)', moneyInput('assets.child529.value', a.child529.value), '', 'assetChild529')}
        </div>
        <div class="grp"><div class="grp-t">Concentrated stock positions</div>
        <table class="bd edit" id="concTable"><thead><tr>
          <th>Position</th><th>Value${DFI.tips.icon('concValue')}</th><th>Cost basis${DFI.tips.icon('concBasis')}</th><th>Gain</th><th>Managed${DFI.tips.icon('concManaged')}</th><th>Target % <span class="thsub">of concentrated</span>${DFI.tips.icon('concTarget')}</th><th></th>
        </tr></thead><tbody>
          ${a.concentrated.map(concRowHTML).join('')}
        </tbody></table>
        <button type="button" class="add" id="addConc">+ Add position</button>
        <div class="help">“Managed” positions fund the Quantinno DEALS Exchange sleeve. Target % sets each position's share of the target concentrated allocation.</div>
        </div>
      </div></div>

      <div class="panel wide"><div class="panel-h">Cash Flow Needs</div><div class="pad">
        <table class="bd edit" id="flowTable"><thead><tr>
          <th>Description</th><th>Amount / yr${DFI.tips.icon('cfAmount')}</th><th>Start${DFI.tips.icon('cfWindow')}</th><th>End</th><th>Funded from${DFI.tips.icon('cfFundFrom')}</th><th></th>
        </tr></thead><tbody>
          ${S.cashFlows.map(flowRowHTML).join('')}
        </tbody></table>
        <button type="button" class="add" id="addFlow">+ Add cash flow need</button>
        <div class="help">One-time needs: set start = end. Amounts are per year over the window; these size the FP Goals bucket.</div>
      </div></div>
      </div>
    </div>

    <div class="pstep advisor-only hidden" data-pstepc="assumptions">
      <div class="panel"><div class="panel-h">Advisor Assumptions <span class="hnote">planning inputs you control — not client data</span></div><div class="pad">
        <div class="grp-t">Expected annual returns</div>
        <div class="two">
          ${fld('Cash', pctInput('returns.cash', R.cash), '', 'retCash')}
          ${fld('Diversified brokerage', pctInput('returns.brokerage', R.brokerage), '', 'retBrokerage')}
          ${fld('Concentrated stock', pctInput('returns.concentrated', R.concentrated), '', 'retConcentrated')}
          ${fld('Illiquid / private', pctInput('returns.illiquid', R.illiquid), '', 'retIlliquid')}
          ${fld('Retirement accounts', pctInput('returns.retirement', R.retirement), '', 'retRetirement')}
          ${fld('Child savings (529)', pctInput('returns.child529', R.child529), '', 'retChild529')}
        </div>
        <div class="grp"><div class="grp-t">Plan horizon &amp; estate</div>
        <div class="two">
          ${fld('Start year', intInput('assumptions.startYear', A.startYear), '', 'startYear')}
          ${fld('Target concentration <span class="sub">(% of portfolio)</span>', pctInput('targets.concentrationPct', S.targets.concentrationPct, 0.5), '', 'targetConcentration')}
          ${fld('Estate tax exemption <span class="sub">(combined)</span>', moneyInput('assumptions.estateExemption', A.estateExemption), '', 'estateExemption')}
          ${fld('Exemption indexing <span class="sub">(per year)</span>', pctInput('assumptions.exemptionGrowthPct', A.exemptionGrowthPct, 0.1), '', 'exemptionGrowth')}
          ${fld('Estate tax rate', pctInput('assumptions.estateTaxRate', A.estateTaxRate, 1), '', 'estateTaxRate')}
          ${fld('Heir rate on pre-tax (IRD)', pctInput('assumptions.heirOrdinaryRate', A.heirOrdinaryRate, 1), '', 'heirIRD')}
        </div></div>
      </div></div>
    </div>

    <div class="pwiz-foot">
      <button type="button" class="ghost hidden" id="pBack">← Back</button>
      <button type="button" id="pNext">Next: advisor assumptions →</button>
    </div>`;

    wire(U.$('view-profile'), S);
    wireProfileSteps(S);

    U.$('addConc').addEventListener('click', () => {
      S.assets.concentrated.push({ id: U.uid(), ticker: 'NEW', value: 0, basis: 0, managed: false, targetPct: 0 });
      DFI.state.save(); renderProfile(S); DFI.main.recalc();
    });
    U.$('addFlow').addEventListener('click', () => {
      S.cashFlows.push({ id: U.uid(), description: 'New need', amount: 0, startYear: S.assumptions.startYear, endYear: S.assumptions.startYear, fundFrom: 'portfolio' });
      DFI.state.save(); renderProfile(S); DFI.main.recalc();
    });
  }

  /* ================= STRATEGY CARDS ================= */

  const STRAT_META = {
    quantinno: {
      color: 'var(--blue)',
      blurb: 'A long/short managed account (130/30-style) run beside the portfolio. The short book constantly realizes losses that offset gains, letting concentrated stock be sold and diversified <b>tax-neutrally</b>.',
    },
    cache: {
      color: 'var(--cyan)',
      blurb: 'Contribute concentrated stock in-kind to a diversified exchange fund — <b>no sale, no tax today</b>. After a 7-year hold you own a diversified basket with the gain still deferred.',
    },
    crt: {
      color: 'var(--green)',
      blurb: 'Contribute appreciated stock to a charitable trust: take a deduction now, the trust sells <b>tax-free</b> and pays you an income stream; the remainder goes to charity.',
    },
    grat: {
      color: 'var(--bluedk)',
      blurb: 'Rolling 2-year GRATs move appreciation <b>above the IRS hurdle rate</b> to your heirs free of gift and estate tax, while principal returns to you via annuity payments.',
    },
    roth: {
      color: 'var(--teal)',
      blurb: 'In low-income years, convert pre-tax retirement dollars to Roth up to a chosen bracket ceiling — pay tax at today’s known rate for <b>tax-free growth and no IRD for heirs</b>.',
    },
  };

  function card(id, S, paramsHTML) {
    const st = S.strategies[id];
    const meta = STRAT_META[id];
    const mod = DFI.strategies[id];
    return `<div class="scard ${st.enabled ? 'on' : ''}" style="--sc:${meta.color}" data-scard="${id}">
      <div class="scard-h">
        <label class="switch"><input type="checkbox" data-bool="strategies.${id}.enabled" ${st.enabled ? 'checked' : ''}><span></span></label>
        <div><div class="scard-t">${mod.label}</div><div class="scard-b">${meta.blurb}</div></div>
      </div>
      <div class="scard-body">${paramsHTML}</div>
    </div>`;
  }

  // Data-driven talk-track bullets for the Strategies tab — keyed to which
  // strategies are actually enabled right now, not a generic strategy primer.
  function strategiesTalkTrack(S) {
    const enabled = Object.keys(S.strategies).filter((id) => S.strategies[id].enabled && DFI.strategies[id]);
    const bullets = [];
    if (!enabled.length) {
      bullets.push(`No strategies are on yet — Results will show the plan matching baseline until at least one is enabled.`);
    } else {
      bullets.push(`${enabled.length} of 5 strategies are active: ${enabled.map((id) => DFI.strategies[id].label).join(', ')}. Toggling one off never deletes its settings, so it's safe to compare combinations live.`);
    }
    if (S.strategies.grat.enabled) {
      bullets.push(`GRATs are actuarially zeroed-out — remind the client the principal comes back to them via annuity payments; only growth above the hurdle rate passes to heirs.`);
    }
    if (S.strategies.crt.enabled) {
      bullets.push(`CRTs are irrevocable — the remainder goes to charity no matter what. Make sure that tradeoff has been discussed before this is turned on for real.`);
    }
    return U.talkTrack(bullets.slice(0, 3));
  }

  function renderStrategies(S) {
    const q = S.strategies.quantinno, c = S.strategies.cache, r = S.strategies.crt,
      g = S.strategies.grat, ro = S.strategies.roth;
    const expOpts = Object.keys(DFI.strategies.quantinno.EXPOSURES).map((k) => ({ v: k, l: k }));

    U.$('view-strategies').innerHTML = `
    ${strategiesTalkTrack(S)}
    <div class="scards">
      ${card('quantinno', S, `<div class="two">
        ${fld('Exchange structure', selectInput('strategies.quantinno.exchangeExposure', q.exchangeExposure, expOpts), '', 'qExchange')}
        ${fld('Overlay structure', selectInput('strategies.quantinno.overlayExposure', q.overlayExposure, expOpts), '', 'qOverlayStruct')}
        ${fld('Overlay amount <span class="sub">(from brokerage)</span>', moneyInput('strategies.quantinno.overlayAllocation', q.overlayAllocation), '', 'qOverlayAmt')}
        ${fld('Annual loss harvest rate', pctInput('strategies.quantinno.lossRate', q.lossRate, 0.5), '', 'qLossRate', 'advisor-only')}
        ${fld('Management fee', pctInput('strategies.quantinno.mgmtFee', q.mgmtFee, 0.05), '', 'qMgmtFee', 'advisor-only')}
        ${fld('Financing spread <span class="sub">(short book)</span>', pctInput('strategies.quantinno.financingSpread', q.financingSpread, 0.05), '', 'qFinancing', 'advisor-only')}
      </div>`)}

      ${card('grat', S, `<div class="two">
        ${fld('Amount to deploy', moneyInput('strategies.grat.totalDeploy', g.totalDeploy), '', 'gDeploy')}
        ${fld('GRAT term (years)', intInput('strategies.grat.termYears', g.termYears), '', 'gTerm')}
        ${fld('7520 hurdle rate', pctInput('strategies.grat.rate7520', g.rate7520, 0.1), '', 'g7520', 'advisor-only')}
        ${fld('Return model', seg('strategies.grat.returnMode', g.returnMode, [{ v: 'historical', l: 'Historical S&amp;P seq.' }, { v: 'fixed', l: 'Fixed rate' }]), '', 'gReturnMode', 'advisor-only')}
        ${fld('Fixed return <span class="sub">(if fixed)</span>', pctInput('strategies.grat.fixedReturn', g.fixedReturn, 0.5), '', 'gFixed', 'advisor-only')}
        ${fld('Admin fee <span class="sub">($/GRAT/yr)</span>', moneyInput('strategies.grat.annualFee', g.annualFee), '', 'gFee', 'advisor-only')}
      </div>`)}

      ${card('cache', S, `<div class="two">
        ${fld('Amount to contribute <span class="sub">(highest-gain first)</span>', moneyInput('strategies.cache.contribution', c.contribution), '', 'cContribution')}
        ${fld('Fund fee drag', pctInput('strategies.cache.feeRate', c.feeRate, 0.05), '', 'cFee', 'advisor-only')}
        ${fld('Lockup (years)', intInput('strategies.cache.lockupYears', c.lockupYears), '', 'cLockup')}
        ${fld('Basket return <span class="sub">(before fee)</span>', pctInput('strategies.cache.returnRate', c.returnRate, 0.25), '', 'cReturn', 'advisor-only')}
        ${fld('Horizon exit', seg('strategies.cache.exit', c.exit, [{ v: 'stepUp', l: 'Hold to step-up' }, { v: 'sell', l: 'Sell at horizon' }]), '', 'cExit')}
      </div>`)}

      ${card('crt', S, `<div class="two">
        ${fld('Amount to contribute <span class="sub">(highest-gain first)</span>', moneyInput('strategies.crt.contribution', r.contribution), '', 'rContribution')}
        ${fld('Unitrust payout rate', pctInput('strategies.crt.payoutRate', r.payoutRate, 0.25), '', 'rPayout')}
        ${fld('Term (years)', intInput('strategies.crt.termYears', r.termYears), '', 'rTerm')}
        ${fld('Trust return', pctInput('strategies.crt.returnRate', r.returnRate, 0.25), '', 'rReturn', 'advisor-only')}
        ${fld('Trust yield <span class="sub">(ordinary-income tier)</span>', pctInput('strategies.crt.yieldPct', r.yieldPct, 0.25), '', 'rYield', 'advisor-only')}
      </div>
      <div class="help">Deduction is computed: contribution × (1 − payout)^term ≈ ${(DFI.strategies.crt.remainderFactor(r.payoutRate / 100, r.termYears) * 100).toFixed(1)}% of the gift. Payouts are taxed WIFO — ordinary income first, then capital gains, then tax-free corpus.</div>`)}

      ${card('roth', S, `<div class="two">
        ${fld('Convert up to top of bracket', selectInput('strategies.roth.bracketCeiling', ro.bracketCeiling, [
          { v: 22, l: '22% bracket' }, { v: 24, l: '24% bracket' }, { v: 32, l: '32% bracket' }, { v: 35, l: '35% bracket' }]), '', 'roCeiling')}
        ${fld('Max conversion per year', moneyInput('strategies.roth.maxAnnual', ro.maxAnnual), '', 'roMax')}
        ${fld('Heir rate on pre-tax', pctInput('strategies.roth.heirOrdinaryRate', ro.heirOrdinaryRate, 1), '', 'roHeir', 'advisor-only')}
      </div>`)}
    </div>`;

    wire(U.$('view-strategies'), S);
  }

  /* ================= WIRING ================= */

  function wire(root, S) {
    root.querySelectorAll('[data-money]').forEach((el) => {
      el.addEventListener('change', () => {
        const v = U.num(el.value);
        setPath(S, el.dataset.money, v);
        el.value = moneyVal(v);
        DFI.state.save(); DFI.main.recalc();
      });
    });
    root.querySelectorAll('[data-num]').forEach((el) => {
      el.addEventListener('change', () => {
        setPath(S, el.dataset.num, Number(el.value) || 0);
        DFI.state.save(); DFI.main.recalc();
      });
    });
    root.querySelectorAll('[data-int]').forEach((el) => {
      el.addEventListener('change', () => {
        setPath(S, el.dataset.int, Math.round(Number(el.value) || 0));
        DFI.state.save(); DFI.main.recalc();
      });
    });
    root.querySelectorAll('[data-str]').forEach((el) => {
      el.addEventListener('change', () => {
        setPath(S, el.dataset.str, el.value);
        DFI.state.save(); DFI.main.recalc();
      });
    });
    root.querySelectorAll('[data-bool]').forEach((el) => {
      el.addEventListener('change', () => {
        setPath(S, el.dataset.bool, el.checked);
        const cardEl = el.closest('.scard');
        if (cardEl) cardEl.classList.toggle('on', el.checked);
        // Strategy on/off changes which talk-track bullets apply — refresh it in place
        // rather than a full re-render, so focus/scroll position isn't disturbed.
        if (root.id === 'view-strategies') {
          const ttBox = root.querySelector('.talktrack');
          if (ttBox) ttBox.outerHTML = strategiesTalkTrack(S);
        }
        DFI.state.save(); DFI.main.recalc();
      });
    });
    root.querySelectorAll('[data-seg]').forEach((segEl) => {
      segEl.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          const raw = btn.dataset.v;
          const asNum = Number(raw);
          setPath(S, segEl.dataset.seg, isNaN(asNum) || raw === '' ? raw : (String(asNum) === raw ? asNum : raw));
          segEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
          DFI.state.save(); DFI.main.recalc();
        });
      });
    });

    // concentrated position rows
    root.querySelectorAll('[data-crow]').forEach((tr) => {
      const i = Number(tr.dataset.crow);
      tr.querySelectorAll('[data-cfield]').forEach((el) => {
        el.addEventListener('change', () => {
          const p = S.assets.concentrated[i];
          const f = el.dataset.cfield;
          if (f === 'ticker') p.ticker = el.value;
          else if (f === 'managed') p.managed = el.checked;
          else if (f === 'targetPct') p.targetPct = Number(el.value) || 0;
          else { p[f] = U.num(el.value); el.value = moneyVal(p[f]); }
          const gainCell = tr.querySelector('.gain');
          if (gainCell) gainCell.textContent = U.money(Math.max(p.value - p.basis, 0));
          DFI.state.save(); DFI.main.recalc();
        });
      });
    });
    root.querySelectorAll('[data-crm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.assets.concentrated.splice(Number(btn.dataset.crm), 1);
        DFI.state.save(); renderProfile(S); DFI.main.recalc();
      });
    });

    // cash flow rows
    root.querySelectorAll('[data-frow]').forEach((tr) => {
      const i = Number(tr.dataset.frow);
      tr.querySelectorAll('[data-ffield]').forEach((el) => {
        el.addEventListener('change', () => {
          const f = S.cashFlows[i];
          const k = el.dataset.ffield;
          if (k === 'description' || k === 'fundFrom') f[k] = el.value;
          else if (k === 'amount') { f.amount = U.num(el.value); el.value = moneyVal(f.amount); }
          else f[k] = Math.round(Number(el.value) || 0);
          DFI.state.save(); DFI.main.recalc();
        });
      });
    });
    root.querySelectorAll('[data-frm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.cashFlows.splice(Number(btn.dataset.frm), 1);
        DFI.state.save(); renderProfile(S); DFI.main.recalc();
      });
    });
  }

  /* ---- guided profile step controller ---- */
  function setProfileStep(step) {
    const present = DFI.state.get().ui.present;
    if (step === 'assumptions' && present) { DFI.main.setView('strategies'); return; }
    profileStep = step;
    document.querySelectorAll('#view-profile .pstep').forEach((el) =>
      el.classList.toggle('hidden', el.dataset.pstepc !== step));
    document.querySelectorAll('#view-profile .wizard .pill').forEach((b) =>
      b.classList.toggle('on', b.dataset.pstep === step));
    const back = U.$('pBack'), next = U.$('pNext');
    if (step === 'gather') {
      back.classList.add('hidden');
      next.textContent = present ? 'Next: choose strategies →' : 'Next: advisor assumptions →';
    } else {
      back.classList.remove('hidden');
      next.textContent = 'Next: choose strategies →';
    }
    window.scrollTo({ top: 0 });
  }

  function wireProfileSteps() {
    document.querySelectorAll('#view-profile .wizard .pill').forEach((b) =>
      b.addEventListener('click', () => setProfileStep(b.dataset.pstep)));
    U.$('pBack').addEventListener('click', () => setProfileStep('gather'));
    U.$('pNext').addEventListener('click', () => {
      const present = DFI.state.get().ui.present;
      if (profileStep === 'gather' && !present) setProfileStep('assumptions');
      else DFI.main.setView('strategies');
    });
    setProfileStep(DFI.state.get().ui.present ? 'gather' : profileStep);
  }

  return { renderProfile, renderStrategies, resetStep: () => setProfileStep('gather') };
})();
