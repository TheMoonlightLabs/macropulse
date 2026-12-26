# MacroPulse v1.0.0

Live **Macro, FX & Crypto Quantitative Signal Engine** built by `@omar`.

- **Live Cloudflare Worker API:** `https://an-omar-macropulse.moonlightlabs.workers.dev`
- **Interactive Dashboard (GitHub Pages):** `https://themoonlightlabs.github.io/macropulse/`

## Architecture
- `src/quant.mjs` — Zero-dependency quantitative finance library (Sharpe, Sortino, Max Drawdown, Historical VaR/CVaR 95%, Wilder's RSI, Z-score, and Cross-Asset Macro Regime classifier).
- `src/worker.mjs` — Cloudflare Worker aggregating live public feeds:
  - **US Treasury Fiscal Data API** (Bills, Notes, Bonds, TIPS, FRN yields)
  - **ECB / Frankfurter FX API** (G6 USD exchange rates)
  - **Coinbase Public Exchange Rates** (BTC, ETH, SOL spot & ratios)
- `scripts/build-worker.mjs` — Bundles `src/quant.mjs` + `src/worker.mjs` into single-file `dist/worker.mjs`.
- `docs/index.html` — Live interactive terminal UI for GitHub Pages.
- `test/quant.test.mjs` — Deterministic Node 22 `node --test` suite covering quant math, regime logic, HTTP routes, and 413 DoS protection.

## Endpoints
- `GET /health` — Service health & endpoint index
- `GET /api/macro/fx` — Live ECB G6 USD FX rates
- `GET /api/macro/yields` — Live US Treasury average interest rates
- `GET /api/crypto/pulse` — Live BTC, ETH, SOL spot & ETH/BTC, SOL/BTC ratios
- `GET /api/signals/briefing` — Unified cross-asset Risk-On/Risk-Off composite score, yield curve slope (bps), implied inflation proxy, and USD Strength Index
- `POST /api/quant/analyze` — Compute full quantitative risk/return metrics on any price series (bounded to 64 KiB / 5000 points)

## Local Verification
```bash
node --test
node scripts/build-worker.mjs
node --check dist/worker.mjs
```
