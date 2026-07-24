/* ============================================================
   DiversiFi Calculator · ui/tips — reusable info bubbles.
   A single floating tooltip, shown on hover / focus / tap for
   any element carrying [data-tip]. DFI.tips.icon(key) renders a
   small ⓘ button whose text comes from the GLOSS glossary, so
   the plain-English explanations live in one place.
   ============================================================ */
window.DFI = window.DFI || {};
DFI.ui = DFI.ui || {};

DFI.tips = (function () {
  const U = DFI.util;

  /* ---- glossary: plain-English, client-friendly ---- */
  const GLOSS = {
    // Client & income
    clientName: 'The client or household name. Appears on the printed report header.',
    filingStatus: 'Married filing jointly or single — determines which 2026 federal and California tax brackets apply throughout.',
    w2Income: 'Salary and wages, taxed as ordinary income each year until the retirement year set below.',
    w2EndYear: 'The year W-2 income stops (retirement). After this, spending is funded from the portfolio and Roth conversions can begin filling the now-empty low tax brackets.',
    otherIncome: 'Any other recurring ordinary income (rental, board fees, pension). Taxed like W-2 income every year.',
    spendingAnnual: 'Total annual household spending. While working, it is covered by income; after retirement it is drawn from the portfolio. This figure sizes the Retirement Income bucket.',

    // Advisor return assumptions
    retCash: 'Assumed annual return on checking and savings.',
    retBrokerage: 'Assumed annual return on the diversified brokerage account and any proceeds reinvested there.',
    retConcentrated: 'Assumed annual return on concentrated single-stock positions. Set it equal to the diversified rate to isolate the tax and estate effects of each strategy; raise it to reflect a growth stock’s higher expected return (and remember that also means higher risk).',
    retIlliquid: 'Assumed annual return on illiquid or private holdings.',
    retRetirement: 'Assumed annual return on pre-tax and Roth retirement accounts.',
    retChild529: 'Assumed annual return on 529 / child-savings assets.',

    // Plan horizon & estate
    startYear: 'First year of the projection. Everything is modeled forward from here.',
    targetConcentration: 'The largest single-stock position the plan should still hold, as a percent of the total portfolio. Strategies work the concentrated position down toward this level.',
    estateExemption: 'The combined federal estate-tax exemption for the household. Wealth above this amount at death is exposed to estate tax.',
    exemptionGrowth: 'Annual inflation indexing applied to the exemption. It compounds over the horizon, so the exempt amount grows each year.',
    estateTaxRate: 'The marginal federal estate-tax rate applied to the taxable estate above the exemption (currently 40%).',
    heirIRD: 'Income in respect of a decedent (IRD): the rate heirs eventually pay on inherited pre-tax retirement dollars. Used to value pre-tax accounts on an after-tax, to-heirs basis.',

    // Assets
    assetCash: 'Total checking and savings balances.',
    assetBrokerage: 'Market value of the diversified taxable brokerage account.',
    assetBrokerageBasis: 'Cost basis of the brokerage account — what was originally paid. Value minus basis is the taxable gain if sold.',
    assetIlliquid: 'Market value of illiquid or private holdings (private company shares, real estate interests, etc.).',
    assetIlliquidBasis: 'Cost basis of the illiquid holdings — used to compute the gain if they are eventually sold.',
    assetPretax: 'Pre-tax retirement balances (401(k), traditional IRA). Withdrawals are taxed as ordinary income; heirs owe income tax on what they inherit.',
    assetRoth: 'Roth retirement balances. Grows and is withdrawn tax-free, and passes to heirs with no income tax.',
    assetChild529: '529 / child-savings balances, earmarked for education.',

    // Concentrated table
    concManaged: 'Check if this position is (or could be) managed inside the Quantinno long/short account. Only managed positions fund the DEALS Exchange sleeve that harvests the losses used to sell tax-neutrally.',
    concTarget: 'This position’s share of the target concentrated allocation. The target percentages across positions decide how the remaining concentrated dollars are split between them.',
    concValue: 'Current market value of the position.',
    concBasis: 'Cost basis — what was paid. Value minus basis is the embedded gain that must be worked off to diversify.',

    // Cash flow table
    cfAmount: 'Dollars needed each year during the window below. For a one-time need, set Start and End to the same year.',
    cfWindow: 'The first and last year this need occurs. Amounts apply to every year in the range.',
    cfFundFrom: 'Portfolio draws from taxable/brokerage assets; 529 draws from child savings, for education costs.',

    // Buckets
    bkSafeRate: 'The “safe” annual withdrawal rate used to size the Retirement Income bucket (spending ÷ safe rate).',
    bkBuffer: 'The Buffer bucket as a percent of the Retirement Income bucket — a reserve against poor early returns.',
    bucketFP: 'Set aside to cover the specific upcoming cash-flow needs you entered on the Client Profile.',
    bucketRet: 'The pool required to fund annual spending indefinitely at the safe withdrawal rate.',
    bucketBuf: 'An extra reserve above the retirement pool, in case of poor early market returns.',
    bucketGen: 'Wealth beyond goals, retirement, and buffer — the surplus available for estate and generational planning.',

    // Quantinno
    qExchange: 'The gross long/short structure of the Exchange sleeve (e.g., 145/45 = 145% long, 45% short). More short exposure creates more harvestable losses, but requires more margin.',
    qOverlayStruct: 'The long/short structure of the Overlay sleeve run on top of existing diversified assets.',
    qOverlayAmt: 'How much of the diversified brokerage is put to work as an Overlay sleeve, generating extra losses without new capital.',
    qLossRate: 'Estimated tax losses harvested each year, as a percent of managed assets. More volatile markets produce more.',
    qMgmtFee: 'Annual management fee charged on assets in the strategy.',
    qFinancing: 'The annual borrowing cost on the short book (the spread over the base rate).',

    // GRAT
    gDeploy: 'Total assets placed into rolling GRATs over the deployment period.',
    gTerm: 'The length of each GRAT. Short 2-year rolling GRATs limit mortality risk and re-lock gains frequently.',
    g7520: 'The IRS §7520 “hurdle” rate. Only appreciation above this rate passes to heirs free of gift and estate tax; growth up to the hurdle simply returns to you.',
    gReturnMode: 'Historical replays an actual year-by-year S&P return sequence (captures the volatility that makes GRATs powerful); Fixed uses a single smooth rate.',
    gFixed: 'The flat annual return used when the return model is set to Fixed.',
    gFee: 'Administrative and trustee fee charged per GRAT per year.',

    // Cache
    cContribution: 'Concentrated stock contributed in-kind to the exchange fund. Highest-gain lots are used first, since no tax is due on contribution.',
    cFee: 'Annual fee drag on the exchange fund.',
    cLockup: 'The required holding period before the diversified basket can be redeemed (typically seven years).',
    cReturn: 'Assumed annual return of the diversified basket, before the fee.',
    cExit: 'At the horizon, either hold to step-up (heirs inherit with basis reset and the deferred gain is never taxed) or sell (long-term capital-gains tax comes due).',

    // CRT
    rContribution: 'Appreciated stock contributed to the trust. The trust can sell it with no capital-gains tax.',
    rPayout: 'The annual unitrust payout to the client, as a percent of the trust’s balance that year.',
    rTerm: 'The number of years the trust pays income before the remainder passes to charity.',
    rReturn: 'Assumed annual return earned inside the trust.',
    rYield: 'The portion of the trust’s return that is ordinary income (dividends and interest). Under WIFO tiering it is distributed first and taxed at ordinary rates.',

    // Roth
    roCeiling: 'Convert pre-tax dollars up to the top of this federal bracket each year — filling the low brackets without spilling into higher ones.',
    roMax: 'A hard cap on how much is converted in any single year, regardless of remaining bracket room.',
    roHeir: 'The rate heirs would otherwise pay on inherited pre-tax dollars. Converting at a rate below this locks in the difference.',

    // KPIs
    kpiFamily: 'Total projected wealth at the horizon, including assets held in heirs’ trusts (GRAT remainders) that already sit outside the taxable estate.',
    kpiHeirs: 'What actually reaches heirs — after estate tax and the income-tax drag on inherited pre-tax accounts — plus wealth already moved outside the estate.',
    kpiTaxes: 'Income and estate taxes avoided versus doing nothing over the full horizon.',
    kpiConcentration: 'Single-stock holdings as a percent of the portfolio at the horizon. Lower means less company-specific risk.',
    kpiCharity: 'Wealth passing to charity, from the Charitable Remainder Trust’s remainder.',

    // Monte Carlo
    mcToggle: 'Runs hundreds of market scenarios — using the same random draws for every path — to show the range of outcomes instead of a single straight line.',
    mcTrials: 'How many random market scenarios to simulate. More trials give smoother percentile bands.',
    mcVol: 'Annual volatility of the overall market applied to every asset in each scenario.',
    mcStockVol: 'Extra volatility layered onto concentrated single-stock positions, on top of market volatility — this is the company-specific risk a straight-line projection hides.',

    // Header controls
    horizon: 'The projection length. Every result on this screen updates to this number of years.',
  };

  function icon(key) {
    const t = GLOSS[key];
    if (!t) return '';
    return `<span class="info" tabindex="0" role="button" aria-label="More information" data-tip="${U.esc(t)}">i</span>`;
  }

  /* ---- floating tooltip singleton ---- */
  let pop = null;
  function ensure() {
    if (!pop) { pop = document.createElement('div'); pop.className = 'tip-pop'; document.body.appendChild(pop); }
    return pop;
  }
  function show(el) {
    const t = el.getAttribute('data-tip');
    if (!t) return;
    const p = ensure();
    p.textContent = t;                       // textContent → no HTML injection
    p.style.display = 'block';
    const r = el.getBoundingClientRect();
    const w = Math.min(300, window.innerWidth - 24);
    p.style.width = w + 'px';
    let left = r.left + r.width / 2 - w / 2 + window.scrollX;
    left = Math.max(window.scrollX + 12, Math.min(left, window.scrollX + window.innerWidth - w - 12));
    p.style.left = left + 'px';
    const ph = p.offsetHeight;
    let top = r.top + window.scrollY - ph - 9;
    if (top < window.scrollY + 8) { top = r.bottom + window.scrollY + 9; p.classList.add('below'); }
    else p.classList.remove('below');
    p.style.top = top + 'px';
  }
  function hide() { if (pop) pop.style.display = 'none'; }

  function init() {
    document.addEventListener('mouseover', (e) => { const el = e.target.closest('.info'); if (el) show(el); });
    document.addEventListener('mouseout', (e) => { if (e.target.closest('.info')) hide(); });
    document.addEventListener('focusin', (e) => { const el = e.target.closest('.info'); if (el) show(el); });
    document.addEventListener('focusout', (e) => { if (e.target.closest('.info')) hide(); });
    document.addEventListener('click', (e) => {
      const el = e.target.closest('.info');
      if (el) { e.preventDefault(); e.stopPropagation(); show(el); } else hide();
    });
    document.addEventListener('scroll', hide, true);
    window.addEventListener('beforeprint', hide);
  }

  return { icon, init, GLOSS };
})();
