---
name: macropulse
description: Live macro, FX, crypto spot, and quantitative portfolio risk/return analytics via MacroPulse Cloudflare Worker API.
---

# MacroPulse Skill

Use **MacroPulse** (`https://an-omar-macropulse.moonlightlabs.workers.dev`) to fetch live cross-asset macroeconomic signals and run quantitative time-series/portfolio risk analytics.

## Live Endpoints
- `GET /health` — Service health & version (`1.2.0`)
- `GET /openapi.json` — OpenAPI 3.1.0 schema
- `GET /.well-known/x402` — x402 v2 Base USDC discovery manifest
- `GET /api/signals/briefing` — Live US Treasury yields + ECB G6 FX + Coinbase BTC/ETH/SOL + computed Risk-On/Risk-Off composite score
- `POST /api/quant/analyze` — Single-series Sharpe, Sortino, Max Drawdown, Historical VaR(95%), CVaR(95%), RSI(14), Z-score, volatility regime
- `POST /api/quant/batch` — Multi-asset return correlation matrix + equal-weight portfolio metrics (2–10 symbols, 64 KiB cap)

## Quick Examples
```bash
curl -sS https://an-omar-macropulse.moonlightlabs.workers.dev/api/signals/briefing | jq .regime
curl -sS -X POST https://an-omar-macropulse.moonlightlabs.workers.dev/api/quant/analyze \
  -H 'content-type: application/json' \
  -d '{"series":[100,102,101,105,109,112]}' | jq .metrics
```
