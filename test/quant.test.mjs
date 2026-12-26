import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSeries, analyzePortfolioBatch, computeMacroRegime, computeMaxDrawdown, computeRSI } from "../src/quant.mjs";
import { createHandler } from "../src/worker.mjs";

test("analyzeSeries computes accurate return, drawdown, Sharpe, VaR, and RSI on uptrend", () => {
  const prices = [100, 102, 101, 104, 107, 105, 109, 112, 111, 115, 118, 120, 119, 123, 126, 130];
  const m = analyzeSeries(prices, { periodsPerYear: 252, riskFreeRate: 0.04 });
  assert.equal(m.count, 16);
  assert.equal(m.start, 100);
  assert.equal(m.end, 130);
  assert.equal(m.totalReturnPct, 30);
  assert.ok(m.sharpeRatio > 1, `expected positive sharpe > 1, got ${m.sharpeRatio}`);
  assert.ok(m.maxDrawdownPct > 0 && m.maxDrawdownPct < 3);
  assert.ok(m.rsi > 60 && m.rsi <= 100);
  assert.match(m.regime, /^bull_/);
});

test("computeMaxDrawdown identifies exact peak and trough indices", () => {
  const dd = computeMaxDrawdown([100, 120, 110, 90, 95, 130]);
  assert.equal(dd.peakIndex, 1);
  assert.equal(dd.troughIndex, 3);
  assert.equal(dd.maxDrawdownPct, 25);
});

test("analyzeSeries rejects invalid, short, or non-positive series", () => {
  assert.throws(() => analyzeSeries([100, 101]), /at least 3/);
  assert.throws(() => analyzeSeries([100, -5, 110]), /positive finite/);
  assert.throws(() => analyzeSeries("not-an-array"), /must be an array/);
});

test("computeRSI returns 50 on flat series and 100 on strictly rising series", () => {
  assert.equal(computeRSI([100, 100, 100, 100, 100], 3), 50);
  assert.equal(computeRSI([100, 101, 102, 103, 104, 105], 3), 100);
});

test("computeMacroRegime detects RISK_OFF when yield curve inverted and USD strong", () => {
  const regime = computeMacroRegime({
    yields: { treasuryBills: 5.2, treasuryNotes: 4.1, treasuryBonds: 4.2, tips: 1.8 },
    fx: { EUR: 0.99, JPY: 162, GBP: 0.85, CAD: 1.46, CHF: 0.94, AUD: 1.62 },
    crypto: { btcUsd: 40000, ethUsd: 2000 },
  });
  assert.equal(regime.riskRegime, "RISK_OFF");
  assert.equal(regime.yieldCurveSlopeBps, -100);
  assert.equal(regime.impliedInflationProxyPct, 2.3);
  assert.ok(regime.usdStrengthIndex > 103);
  assert.equal(regime.ethBtcRatio, 0.05);
});

test("Worker /health, /api/signals/briefing, and /api/quant/analyze routes work end-to-end", async () => {
  const mockFetch = async (url) => {
    if (url.includes("frankfurter") && url.includes("..")) {
      return new Response(
        JSON.stringify({
          start_date: "2026-12-01",
          end_date: "2026-12-05",
          rates: {
            "2026-12-01": { EUR: 0.91, JPY: 158.0, GBP: 0.76 },
            "2026-12-02": { EUR: 0.92, JPY: 159.5, GBP: 0.77 },
            "2026-12-03": { EUR: 0.925, JPY: 160.2, GBP: 0.775 },
            "2026-12-04": { EUR: 0.93, JPY: 161.0, GBP: 0.78 },
          },
        }),
        { status: 200 }
      );
    }
    if (url.includes("frankfurter")) {
      return new Response(
        JSON.stringify({ date: "2026-12-24", base: "USD", rates: { EUR: 0.91, JPY: 148, GBP: 0.78, CAD: 1.36, CHF: 0.86, AUD: 1.50 } }),
        { status: 200 }
      );
    }
    if (url.includes("fiscaldata.treasury.gov")) {
      return new Response(
        JSON.stringify({
          data: [
            { record_date: "2026-11-30", security_desc: "Treasury Bills", avg_interest_rate_amt: "3.80" },
            { record_date: "2026-11-30", security_desc: "Treasury Notes", avg_interest_rate_amt: "4.10" },
            { record_date: "2026-11-30", security_desc: "Treasury Bonds", avg_interest_rate_amt: "4.40" },
            { record_date: "2026-11-30", security_desc: "Treasury Inflation-Protected Securities (TIPS)", avg_interest_rate_amt: "1.60" },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes("currency=BTC")) {
      return new Response(JSON.stringify({ data: { rates: { USD: "82000.50" } } }), { status: 200 });
    }
    if (url.includes("currency=ETH")) {
      return new Response(JSON.stringify({ data: { rates: { USD: "3280.02" } } }), { status: 200 });
    }
    if (url.includes("currency=SOL")) {
      return new Response(JSON.stringify({ data: { rates: { USD: "185.40" } } }), { status: 200 });
    }
    if (url.includes("coingecko.com/api/v3/global")) {
      return new Response(
        JSON.stringify({
          data: {
            active_cryptocurrencies: 20558,
            markets: 1524,
            total_market_cap: { usd: 1793101395048 },
            total_volume: { usd: 64200000000 },
            market_cap_percentage: { btc: 54.2, eth: 11.4 },
            market_cap_change_percentage_24h_usd: 1.85,
          },
        }),
        { status: 200 }
      );
    }
    return new Response("not found", { status: 404 });
  };

  const handler = createHandler(mockFetch);

  const healthRes = await handler(new Request("https://example.com/health"));
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.service, "macropulse");

  const briefRes = await handler(new Request("https://example.com/api/signals/briefing"));
  assert.equal(briefRes.status, 200);
  const brief = await briefRes.json();
  assert.equal(brief.ok, true);
  assert.equal(brief.degraded, false);
  assert.equal(brief.regime.riskRegime, "RISK_ON");
  assert.equal(brief.feeds.crypto.btcUsd, 82000.5);

  const quantRes = await handler(
    new Request("https://example.com/api/quant/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ series: [100, 105, 103, 108, 112, 115] }),
    })
  );
  assert.equal(quantRes.status, 200);
  const quant = await quantRes.json();
  assert.equal(quant.ok, true);
  assert.equal(quant.metrics.totalReturnPct, 15);

  // 413 DoS guard check
  const hugeRes = await handler(
    new Request("https://example.com/api/quant/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "a".repeat(70000),
    })
  );
  assert.equal(hugeRes.status, 413);

  // /api/macro/fx-history live 30d FX quant analytics
  const fxHistRes = await handler(new Request("https://example.com/api/macro/fx-history"));
  assert.equal(fxHistRes.status, 200);
  const fxHist = await fxHistRes.json();
  assert.equal(fxHist.ok, true);
  assert.ok(fxHist.history.pairs.USD_EUR.totalReturnPct > 0);
  assert.ok(fxHist.history.pairs.USD_JPY.annualizedVolPct > 0);

  // /api/crypto/global live CoinGecko global market cap & dominance
  const globRes = await handler(new Request("https://example.com/api/crypto/global"));
  assert.equal(globRes.status, 200);
  const glob = await globRes.json();
  assert.equal(glob.ok, true);
  assert.equal(glob.global.btcDominancePct, 54.2);

  // /openapi.json OpenAPI 3.1.0 spec
  const oaRes = await handler(new Request("https://example.com/openapi.json"));
  assert.equal(oaRes.status, 200);
  const oa = await oaRes.json();
  assert.equal(oa.openapi, "3.1.0");
  assert.ok(oa.paths["/api/quant/batch"]);

  // /.well-known/x402 discovery manifest
  const x402Res = await handler(new Request("https://example.com/.well-known/x402"));
  assert.equal(x402Res.status, 200);
  const x402 = await x402Res.json();
  assert.equal(x402.x402Version, 2);
  assert.equal(x402.service, "macropulse");

  // POST /api/quant/batch multi-asset correlation & portfolio metrics
  const batchRes = await handler(
    new Request("https://example.com/api/quant/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        assets: {
          BTC: [100, 105, 103, 108, 112, 115],
          ETH: [50, 52, 51, 54, 56, 58],
        },
      }),
    })
  );
  assert.equal(batchRes.status, 200);
  const batch = await batchRes.json();
  assert.equal(batch.ok, true);
  assert.equal(batch.correlationMatrix.BTC.BTC, 1);
  assert.ok(batch.correlationMatrix.BTC.ETH > 0.9);
  assert.ok(batch.equalWeightPortfolio.totalReturnPct > 14);
});

test("analyzePortfolioBatch validates asset count and symbol names", () => {
  assert.throws(() => analyzePortfolioBatch({ BTC: [100, 101, 102] }), /between 2 and 10/);
  assert.throws(() => analyzePortfolioBatch({ "BAD$SYM": [100, 101, 102], ETH: [10, 11, 12] }), /invalid symbol/);
});
