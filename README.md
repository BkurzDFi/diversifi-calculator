# DiversiFi Calculator — Multi-Strategy Wealth Illustration

Client-facing calculator that answers: **"Within 10 / 15 / 20 years, how do these strategies benefit you over time?"** Models three paths — hold everything, sell outright to the target allocation today (paying the capital-gains bill), and a plan combining up to five strategies — each toggleable with editable assumptions.

## Run it

Double-click **`start.command`** — it starts a local server and opens the app at http://127.0.0.1:8767.
(Or `node server.js` / `python3 serve.py` from this folder.)

No build step, no dependencies. Vanilla HTML/JS/CSS.

## Strategies modeled

| Strategy | v1 model |
|---|---|
| **Quantinno Long/Short** | Exchange sleeve (managed concentrated stock) + overlay sleeve; annual harvested losses fund tax-neutral sales toward the target concentration; years-to-diversification matrix by structure × cost basis |
| **Rolling GRATs** | Real annual vintages (52.5/47.5 payment schedule ×(1+7520 rate), zeroed-out); annuities recycle into new vintages; remainders pass to an heirs' pool outside the estate. Detail panel also replicates the planning spreadsheet's 40-quarterly-vintage historical illustration (~$21M to heirs / ~$8.5M estate tax saved) |
| **Cache Exchange Fund** | In-kind contribution (highest-gain lots), carryover basis, 7-yr lockup, fee drag; exit via step-up or sale at horizon |
| **Charitable Remainder Trust** | Computed §7520-style deduction (contribution × (1−payout)^term, 10% remainder test warning, 30%-of-AGI cap + carryforward), tax-free diversification inside the trust, WIFO-tiered unitrust payouts (ordinary → capital gain → corpus), remainder to charity |
| **Roth Conversions** | Annual conversions up to a chosen federal bracket ceiling; automatic — waits for W-2 income to stop |

## Engine

- Year-by-year simulation (`js/projection.js`): income → strategies → taxes (2026 federal + California MFJ brackets, LTCG stacking, NIIT, loss carryforwards, deduction caps) → cash needs (withdrawal order: cash → brokerage → concentrated → pre-tax grossed-up) → growth.
- Baseline and plan run on deep-cloned accounts; per-strategy solo runs power the benefit-attribution chart.
- Horizon metrics: family wealth, after-tax liquidation, wealth to heirs (step-up, IRD haircut, estate tax above the inflation-indexed exemption, + GRAT pool), cumulative taxes saved.
- **Monte Carlo** (Results tab): seeded trials with a systematic equity shock plus extra single-stock volatility on concentrated positions; hold and plan share identical draws (common random numbers), P10/P50/P90 bands, downside tiles, and win rate. Deterministic per seed — same inputs always reproduce the same bands.

## Sanity checks

Run `DFI.debug.selfTest()` in the browser console — asserts bracket boundaries, marginal-stack additivity, loss netting, closed-form baseline growth, GRAT payment schedule and the spreadsheet anchors.

## Client-friendliness

- **Info bubbles** — an ⓘ next to nearly every input, KPI, bucket, and strategy parameter. Hover, focus, or tap for a plain-English explanation. All ~75 explanations live in one glossary (`js/ui/tips.js` → `GLOSS`); the floating tooltip is a single edge-aware singleton reused across all views.
- **Orientation banners** — each tab opens with a one-line "what this is / what to do" strip (Step 1 Gather → Step 2 Choose → Step 3 Compare), so no screen is a cold wall of inputs.
- **Advisor vs. client inputs** — the Client Profile separates "what you gather from the client" (income, assets, needs) from "Advisor Assumptions" (return and tax rates you control), each labeled in its panel header.

## Notes

- Demo preset mirrors the ~$31.3M planning spreadsheet (Meta / Nvidia / Roblox / OpenAI, buckets $814K / $10M / $5M / $15.4M).
- Scenario save/compare persists in localStorage; saved scenarios re-run through the engine and appear side by side in a comparison table at the bottom of Results (load/delete inline).
- ⎙ Print report (or Cmd+P) assembles a dedicated client document: branded header, KPI strip, outcomes → allocation → buckets → every enabled strategy's detail panel → tax picture → assumptions appendix → disclaimer. Interactive controls are stripped; each section starts a new page.
- Simplifications are labeled in-app (CRT payout tiers, deduction factor vs §7520 tables, flat return rates). Illustrative only — not investment, tax, or legal advice.
