/* ============================================================
   Strategy · Quantinno DEALS long/short (Exchange + Overlay)
   Ported from Quantinno-long-short-visualizer: sleeves generate
   harvestable losses; losses let concentrated stock be sold
   tax-neutrally until the target allocation is reached.
   ============================================================ */
window.DFI = window.DFI || {};
DFI.strategies = DFI.strategies || {};

DFI.strategies.quantinno = (function () {
  const U = DFI.util;

  const EXPOSURES = {
    '130/30': { long: 130, short: 30, note: 'Quantinno default (Reg-T)' },
    '145/45': { long: 145, short: 45, note: 'Reg-T maximum' },
    '175/75': { long: 175, short: 75, note: 'Higher extension (Portfolio Margin)' },
  };

  // 130/30 is the 1.0x anchor; more short = more tax-lot surface area.
  function lossMultiplierFor(shortPct) {
    if (shortPct <= 0) return 0;
    return 0.5 + 0.5 * (shortPct / 30);
  }

  function init(S, acct) {
    const q = S.strategies.quantinno;
    const exExp = EXPOSURES[q.exchangeExposure] || EXPOSURES['130/30'];
    const ovExp = EXPOSURES[q.overlayExposure] || EXPOSURES['130/30'];

    // Exchange sleeve = managed concentrated positions (post Cache/CRT carve-outs).
    const managedValue = U.sum(acct.concentrated.filter((p) => p.managed), (p) => p.value);
    const exchangeAlloc = managedValue;
    const overlayAlloc = Math.min(q.overlayAllocation, acct.brokerage.value);

    // Planned sale: reduce total concentrated to the target % of the portfolio.
    const totalAssets = acct.cash.value + acct.brokerage.value +
      U.sum(acct.concentrated, (p) => p.value) + acct.illiquid.value +
      acct.pretax.value + acct.roth.value + acct.child529.value + acct.cacheFund.value;
    const concNow = U.sum(acct.concentrated, (p) => p.value);
    const targetValue = totalAssets * (S.targets.concentrationPct / 100);
    const plannedSale = Math.max(concNow - targetValue, 0);

    // Blended embedded-gain ratio of the planned sale (lowest gain lots first).
    const ratio = (p) => (p.value > 0 ? Math.max(p.value - p.basis, 0) / p.value : 0);
    const ordered = [...acct.concentrated].sort((a, b) => ratio(a) - ratio(b));
    let rem = plannedSale, gainToOffset = 0;
    for (const p of ordered) {
      if (rem <= 0) break;
      const slice = Math.min(p.value, rem);
      gainToOffset += slice * ratio(p);
      rem -= slice;
    }
    const effGainRatio = plannedSale > 0 ? gainToOffset / plannedSale : 0;

    const lossRate = q.lossRate / 100;
    const annualLosses = exchangeAlloc * lossRate * lossMultiplierFor(exExp.short) +
      overlayAlloc * lossRate * lossMultiplierFor(ovExp.short);

    return {
      exchangeAlloc, overlayAlloc, exExp, ovExp,
      plannedSale, gainToOffset, effGainRatio,
      lossRate, annualLosses,
      soldToDate: 0, lossesToDate: 0, gainsOffsetToDate: 0, feesToDate: 0,
      remainingSale: plannedSale,
      yearsToDiversify: annualLosses > 0 ? gainToOffset / annualLosses : Infinity,
    };
  }

  function applyYear(ctx, yr, acct, S) {
    const q = S.strategies.quantinno;
    if (ctx.exchangeAlloc + ctx.overlayAlloc <= 0) return;

    const losses = ctx.annualLosses;
    yr.harvestedLosses += losses;
    ctx.lossesToDate += losses;

    // Re-solve the sale need against CURRENT values (the stock keeps growing),
    // then sell tax-neutrally: losses fund sale capacity against embedded gains.
    const totalNow = acct.cash.value + acct.brokerage.value +
      U.sum(acct.concentrated, (p) => p.value) + acct.illiquid.value +
      acct.pretax.value + acct.roth.value + acct.child529.value +
      acct.cacheFund.value + acct.gratAssets.value;
    const concNow = U.sum(acct.concentrated, (p) => p.value);
    const saleNeed = Math.max(concNow - totalNow * (S.targets.concentrationPct / 100), 0);
    if (saleNeed > 0) {
      // Blended embedded-gain ratio of the lots that would be sold first.
      const ratio = (p) => (p.value > 0 ? Math.max(p.value - p.basis, 0) / p.value : 0);
      const ordered = [...acct.concentrated].sort((a, b) => ratio(a) - ratio(b));
      let rem = saleNeed, gainNeed = 0;
      for (const p of ordered) {
        if (rem <= 0) break;
        const slice = Math.min(p.value, rem);
        gainNeed += slice * ratio(p);
        rem -= slice;
      }
      const effRatio = gainNeed / saleNeed;
      const capacity = effRatio > 0 ? losses / effRatio : saleNeed;
      const saleAmt = Math.min(capacity, saleNeed);
      if (saleAmt > 0) {
        const r = DFI.projection.takeConcentrated(acct, saleAmt, 'lowGainFirst');
        yr.realizedGains += r.gain;
        ctx.gainsOffsetToDate += r.gain;
        // Proceeds reinvest into the diversified benchmark at fresh basis.
        acct.brokerage.value += r.taken;
        acct.brokerage.basis += r.taken;
        ctx.soldToDate += r.taken;
      }
    }

    const managed = ctx.exchangeAlloc + ctx.overlayAlloc;
    const shortDollars = ctx.exchangeAlloc * ctx.exExp.short / 100 + ctx.overlayAlloc * ctx.ovExp.short / 100;
    const fees = managed * (q.mgmtFee / 100) + shortDollars * (q.financingSpread / 100);
    yr.fees += fees;
    ctx.feesToDate += fees;
  }

  // Years-to-full-diversification matrix: cost basis % × structure.
  function matrix(lossRatePct) {
    const rate = lossRatePct / 100;
    const structures = Object.keys(EXPOSURES);
    const basisCols = [0, 25, 50, 75];
    return structures.map((s) => ({
      structure: s,
      cells: basisCols.map((b) => {
        const mult = lossMultiplierFor(EXPOSURES[s].short);
        const years = rate * mult > 0 ? (1 - b / 100) / (rate * mult) : Infinity;
        return { basisPct: b, years };
      }),
    }));
  }

  function detail(ctx, S) {
    const status = S.profile.filingStatus;
    const taxSavingsUnlocked = DFI.tax.ltcgTax(ctx.gainsOffsetToDate, S.profile.w2Income, status).total;
    return {
      ...ctx,
      matrix: matrix(S.strategies.quantinno.lossRate),
      taxSavingsUnlocked,
      familyValuePreserved: ctx.soldToDate,
    };
  }

  function summary(ctx) {
    return {
      label: 'Quantinno Long/Short',
      headline: `${U.money(ctx.lossesToDate)} losses harvested · ${U.money(ctx.soldToDate)} diversified tax-neutrally`,
    };
  }

  return { id: 'quantinno', label: 'Quantinno Long/Short', color: 'var(--blue)', EXPOSURES, lossMultiplierFor, init, applyYear, detail, summary, matrix };
})();
