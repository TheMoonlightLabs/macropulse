// Auto-generated single-file Cloudflare Worker bundle — do not edit directly.
/**
 * MacroPulse — Zero-dependency quantitative finance & macro regime engine.
 * Runs identically in Node.js 22 and Cloudflare Workers.
 */

export const MAX_SERIES_LENGTH = 5000;
export const MIN_SERIES_LENGTH = 3;

export function round(value, decimals = 4) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function validateSeries(series) {
  if (!Array.isArray(series)) {
    throw new Error("series must be an array of positive finite numbers");
  }
  if (series.length < MIN_SERIES_LENGTH) {
    throw new Error(`series must contain at least ${MIN_SERIES_LENGTH} data points`);
  }
  if (series.length > MAX_SERIES_LENGTH) {
    throw new Error(`series exceeds maximum length of ${MAX_SERIES_LENGTH}`);
  }
  const clean = new Array(series.length);
  for (let i = 0; i < series.length; i++) {
    const v = Number(series[i]);
    if (!Number.isFinite(v) || v <= 0) {
      throw new Error(`invalid price at index ${i}: must be a positive finite number`);
    }
    clean[i] = v;
  }
  return clean;
}

export function computeSimpleReturns(prices) {
  const returns = new Array(prices.length - 1);
  for (let i = 1; i < prices.length; i++) {
    returns[i - 1] = (prices[i] - prices[i - 1]) / prices[i - 1];
  }
  return returns;
}

export function computeMaxDrawdown(prices) {
  let peak = prices[0];
  let peakIdx = 0;
  let maxDd = 0;
  let bestPeakIdx = 0;
  let bestTroughIdx = 0;

  for (let i = 1; i < prices.length; i++) {
    if (prices[i] > peak) {
      peak = prices[i];
      peakIdx = i;
    }
    const dd = (peak - prices[i]) / peak;
    if (dd > maxDd) {
      maxDd = dd;
      bestPeakIdx = peakIdx;
      bestTroughIdx = i;
    }
  }
  return {
    maxDrawdownPct: round(maxDd * 100, 3),
    peakIndex: bestPeakIdx,
    troughIndex: bestTroughIdx,
  };
}

export function computeRSI(prices, period = 14) {
  const effectivePeriod = Math.min(Math.max(2, Math.floor(period)), prices.length - 1);
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= effectivePeriod; i++) {
    const diff = prices[i] - prices[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / effectivePeriod;
  let avgLoss = losses / effectivePeriod;

  for (let i = effectivePeriod + 1; i < prices.length; i++) {
    const diff = prices[i] - prices[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (effectivePeriod - 1) + gain) / effectivePeriod;
    avgLoss = (avgLoss * (effectivePeriod - 1) + loss) / effectivePeriod;
  }

  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return round(100 - 100 / (1 + rs), 2);
}

export function analyzeSeries(rawSeries, options = {}) {
  const prices = validateSeries(rawSeries);
  const periodsPerYear = Number.isFinite(Number(options.periodsPerYear)) && Number(options.periodsPerYear) > 0
    ? Math.min(Number(options.periodsPerYear), 8760)
    : 252;
  const riskFreeRate = Number.isFinite(Number(options.riskFreeRate))
    ? Math.max(-0.1, Math.min(0.5, Number(options.riskFreeRate)))
    : 0.04;
  const rsiPeriod = Number.isFinite(Number(options.rsiPeriod)) ? Number(options.rsiPeriod) : 14;

  const returns = computeSimpleReturns(prices);
  const n = returns.length;

  const start = prices[0];
  const end = prices[prices.length - 1];
  const totalReturn = (end - start) / start;
  const years = n / periodsPerYear;
  const cagr = years > 0 ? Math.pow(end / start, 1 / years) - 1 : totalReturn;

  let sum = 0;
  for (let i = 0; i < n; i++) sum += returns[i];
  const mean = sum / n;

  let varSum = 0;
  let downVarSum = 0;
  let downCount = 0;
  const rfPerPeriod = riskFreeRate / periodsPerYear;

  for (let i = 0; i < n; i++) {
    const d = returns[i] - mean;
    varSum += d * d;
    const excessDown = returns[i] - rfPerPeriod;
    if (excessDown < 0) {
      downVarSum += excessDown * excessDown;
      downCount++;
    }
  }

  const std = n > 1 ? Math.sqrt(varSum / (n - 1)) : 0;
  const annualizedVol = std * Math.sqrt(periodsPerYear);
  const downsideStd = downCount > 0 ? Math.sqrt(downVarSum / n) : 0;
  const annualizedDownVol = downsideStd * Math.sqrt(periodsPerYear);

  const annualizedMean = mean * periodsPerYear;
  const sharpe = annualizedVol > 1e-12 ? (annualizedMean - riskFreeRate) / annualizedVol : 0;
  const sortino = annualizedDownVol > 1e-12 ? (annualizedMean - riskFreeRate) / annualizedDownVol : 0;

  // Historical VaR(95%) & CVaR(95%)
  const sorted = [...returns].sort((a, b) => a - b);
  const varIdx = Math.max(0, Math.floor(0.05 * sorted.length));
  const var95 = -sorted[varIdx];
  let tailSum = 0;
  for (let i = 0; i <= varIdx; i++) tailSum += sorted[i];
  const cvar95 = -(tailSum / (varIdx + 1));

  // Latest price Z-score
  let pSum = 0;
  for (let i = 0; i < prices.length; i++) pSum += prices[i];
  const pMean = pSum / prices.length;
  let pVar = 0;
  for (let i = 0; i < prices.length; i++) {
    const d = prices[i] - pMean;
    pVar += d * d;
  }
  const pStd = Math.sqrt(pVar / prices.length);
  const zScoreLatest = pStd > 1e-12 ? (end - pMean) / pStd : 0;

  const dd = computeMaxDrawdown(prices);
  const rsi = computeRSI(prices, rsiPeriod);

  let regime = "sideways";
  if (totalReturn > 0.03) {
    regime = annualizedVol > 0.35 ? "bull_high_vol" : "bull_low_vol";
  } else if (totalReturn < -0.03) {
    regime = annualizedVol > 0.35 ? "bear_high_vol" : "bear_low_vol";
  }

  return {
    count: prices.length,
    start: round(start, 4),
    end: round(end, 4),
    totalReturnPct: round(totalReturn * 100, 3),
    cagrPct: round(cagr * 100, 3),
    annualizedVolPct: round(annualizedVol * 100, 3),
    sharpeRatio: round(sharpe, 3),
    sortinoRatio: round(sortino, 3),
    maxDrawdownPct: dd.maxDrawdownPct,
    peakIndex: dd.peakIndex,
    troughIndex: dd.troughIndex,
    var95Pct: round(var95 * 100, 3),
    cvar95Pct: round(cvar95 * 100, 3),
    rsi,
    zScoreLatest: round(zScoreLatest, 3),
    regime,
  };
}

/**
 * Compute cross-asset macro regime from live Treasury yields, G6 FX rates, and Crypto spot.
 */
export function computeMacroRegime({ yields = {}, fx = {}, crypto = {} }) {
  const bills = Number(yields.treasuryBills);
  const notes = Number(yields.treasuryNotes);
  const bonds = Number(yields.treasuryBonds);
  const tips = Number(yields.tips);

  const yieldCurveSlopeBps =
    Number.isFinite(bonds) && Number.isFinite(bills) ? round((bonds - bills) * 100, 1) : null;
  const impliedInflationProxyPct =
    Number.isFinite(notes) && Number.isFinite(tips) ? round(notes - tips, 3) : null;

  // Baseline G6 USD exchange rates for normalized USD Strength Index (100 = neutral)
  const baseline = { EUR: 0.92, JPY: 150.0, GBP: 0.79, CAD: 1.38, CHF: 0.88, AUD: 1.52 };
  const weights = { EUR: 0.42, JPY: 0.22, GBP: 0.14, CAD: 0.10, CHF: 0.06, AUD: 0.06 };
  let weightedLogRatio = 0;
  let weightSum = 0;
  for (const [ccy, w] of Object.entries(weights)) {
    const rate = Number(fx[ccy]);
    if (Number.isFinite(rate) && rate > 0) {
      weightedLogRatio += w * Math.log(rate / baseline[ccy]);
      weightSum += w;
    }
  }
  const usdStrengthIndex = weightSum > 0 ? round(100 * Math.exp(weightedLogRatio / weightSum), 2) : null;

  // Composite Risk-On Score (0 = Extreme Risk-Off, 50 = Neutral, 100 = Risk-On)
  let score = 50;
  const signals = [];

  if (yieldCurveSlopeBps !== null) {
    if (yieldCurveSlopeBps < -25) {
      score -= 15;
      signals.push(`Yield curve inverted (${yieldCurveSlopeBps} bps Bonds-Bills): restrictive monetary stance.`);
    } else if (yieldCurveSlopeBps > 25) {
      score += 12;
      signals.push(`Yield curve positively sloped (+${yieldCurveSlopeBps} bps): expansionary credit signal.`);
    } else {
      signals.push(`Yield curve flat (${yieldCurveSlopeBps} bps): late-cycle transition zone.`);
    }
  }

  if (usdStrengthIndex !== null) {
    if (usdStrengthIndex > 103) {
      score -= 12;
      signals.push(`Strong USD index (${usdStrengthIndex}): tighter global dollar liquidity.`);
    } else if (usdStrengthIndex < 97) {
      score += 12;
      signals.push(`Soft USD index (${usdStrengthIndex}): looser global liquidity tailwind.`);
    } else {
      signals.push(`Balanced USD index (${usdStrengthIndex}): neutral FX liquidity.`);
    }
  }

  const btcUsd = Number(crypto.btcUsd);
  const ethBtc = Number(crypto.ethUsd) && btcUsd > 0 ? Number(crypto.ethUsd) / btcUsd : null;
  if (Number.isFinite(btcUsd) && btcUsd > 0) {
    if (btcUsd >= 70000) {
      score += 10;
      signals.push(`BTC spot elevated ($${Math.round(btcUsd).toLocaleString()}): high digital-asset risk appetite.`);
    } else if (btcUsd < 45000) {
      score -= 10;
      signals.push(`BTC spot defensive ($${Math.round(btcUsd).toLocaleString()}): risk-off crypto positioning.`);
    } else {
      signals.push(`BTC spot mid-range ($${Math.round(btcUsd).toLocaleString()}): consolidating risk regime.`);
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const riskRegime = score >= 60 ? "RISK_ON" : score <= 40 ? "RISK_OFF" : "NEUTRAL";

  return {
    riskRegime,
    compositeScore: score,
    yieldCurveSlopeBps,
    impliedInflationProxyPct,
    usdStrengthIndex,
    ethBtcRatio: ethBtc !== null ? round(ethBtc, 5) : null,
    signals,
  };
}

/**
 * Multi-asset batch quantitative analysis:
 * Computes per-asset metrics, pairwise return correlation matrix, and equal-weight portfolio metrics.
 */
export function analyzePortfolioBatch(assets, options = {}) {
  if (!assets || typeof assets !== "object" || Array.isArray(assets)) {
    throw new Error("assets must be an object mapping symbol -> positive price array");
  }
  const symbols = Object.keys(assets);
  if (symbols.length < 2 || symbols.length > 10) {
    throw new Error("assets must contain between 2 and 10 symbols");
  }

  const perAsset = {};
  const returnsMap = {};
  let minReturnLen = Infinity;

  for (const sym of symbols) {
    if (!/^[A-Za-z0-9._-]{1,16}$/.test(sym)) {
      throw new Error(`invalid symbol name: ${sym}`);
    }
    const clean = validateSeries(assets[sym]);
    perAsset[sym] = analyzeSeries(clean, options);
    const rets = computeSimpleReturns(clean);
    returnsMap[sym] = rets;
    if (rets.length < minReturnLen) minReturnLen = rets.length;
  }

  // Pairwise Pearson correlation on aligned trailing returns
  const correlationMatrix = {};
  for (const a of symbols) {
    correlationMatrix[a] = {};
    const ra = returnsMap[a].slice(-minReturnLen);
    const ma = ra.reduce((acc, x) => acc + x, 0) / minReturnLen;
    for (const b of symbols) {
      if (a === b) {
        correlationMatrix[a][b] = 1;
        continue;
      }
      const rb = returnsMap[b].slice(-minReturnLen);
      const mb = rb.reduce((acc, x) => acc + x, 0) / minReturnLen;
      let cov = 0, va = 0, vb = 0;
      for (let i = 0; i < minReturnLen; i++) {
        const da = ra[i] - ma;
        const db = rb[i] - mb;
        cov += da * db;
        va += da * da;
        vb += db * db;
      }
      const denom = Math.sqrt(va * vb);
      correlationMatrix[a][b] = denom > 1e-12 ? round(cov / denom, 4) : 0;
    }
  }

  // Equal-weight synthetic portfolio price curve starting at 100
  const eqPrices = [100];
  for (let i = 0; i < minReturnLen; i++) {
    let avgRet = 0;
    for (const sym of symbols) {
      const r = returnsMap[sym];
      avgRet += r[r.length - minReturnLen + i];
    }
    avgRet /= symbols.length;
    eqPrices.push(eqPrices[eqPrices.length - 1] * (1 + avgRet));
  }
  const equalWeightPortfolio = analyzeSeries(eqPrices, options);

  return {
    symbols,
    alignedPeriods: minReturnLen,
    perAsset,
    correlationMatrix,
    equalWeightPortfolio,
  };
}

const VERSION = "1.4.0";
const MAX_BODY_BYTES = 65536; // 64 KiB DoS guard
const UPSTREAM_TIMEOUT_MS = 6500;

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "x-content-type-options": "nosniff",
  "cache-control": "public, max-age=30",
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

async function fetchJsonWithTimeout(fetchImpl, url, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      headers: { accept: "application/json", "user-agent": "MacroPulse-Worker/1.0" },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`upstream ${url} returned HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveFX(fetchImpl = fetch) {
  const url = "https://api.frankfurter.dev/v1/latest?from=USD&to=EUR,GBP,JPY,CHF,CAD,AUD";
  const data = await fetchJsonWithTimeout(fetchImpl, url);
  const rawRates = data.rates && typeof data.rates === "object" ? data.rates : {};
  const rates = {};
  for (const [k, v] of Object.entries(rawRates)) {
    const num = Number(v);
    if (/^[A-Z]{3}$/.test(k) && Number.isFinite(num) && num > 0) {
      rates[k] = num;
    }
  }
  return {
    source: "ECB via Frankfurter",
    date: typeof data.date === "string" ? data.date : null,
    base: typeof data.base === "string" ? data.base : "USD",
    rates,
  };
}

export async function fetchLiveTreasuryYields(fetchImpl = fetch) {
  const url =
    "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=15";
  const data = await fetchJsonWithTimeout(fetchImpl, url);
  const rows = Array.isArray(data?.data) ? data.data : [];
  const latestDate = rows[0]?.record_date || null;
  const latestRows = latestDate ? rows.filter((r) => r.record_date === latestDate) : rows;

  const findRate = (substr) => {
    const row = latestRows.find((r) =>
      String(r.security_desc || "").toLowerCase().includes(substr.toLowerCase())
    );
    return row ? Number(row.avg_interest_rate_amt) : null;
  };

  return {
    source: "US Treasury Fiscal Data",
    recordDate: latestDate,
    treasuryBills: findRate("Treasury Bills"),
    treasuryNotes: findRate("Treasury Notes"),
    treasuryBonds: findRate("Treasury Bonds"),
    tips: findRate("TIPS"),
    frn: findRate("Floating Rate Notes"),
  };
}

export async function fetchLiveCrypto(fetchImpl = fetch) {
  const [btcData, ethData, solData] = await Promise.all([
    fetchJsonWithTimeout(fetchImpl, "https://api.coinbase.com/v2/exchange-rates?currency=BTC"),
    fetchJsonWithTimeout(fetchImpl, "https://api.coinbase.com/v2/exchange-rates?currency=ETH"),
    fetchJsonWithTimeout(fetchImpl, "https://api.coinbase.com/v2/exchange-rates?currency=SOL"),
  ]);

  const btcUsd = Number(btcData?.data?.rates?.USD || 0);
  const ethUsd = Number(ethData?.data?.rates?.USD || 0);
  const solUsd = Number(solData?.data?.rates?.USD || 0);

  return {
    source: "Coinbase Public Exchange Rates",
    btcUsd: btcUsd > 0 ? round(btcUsd, 2) : null,
    ethUsd: ethUsd > 0 ? round(ethUsd, 2) : null,
    solUsd: solUsd > 0 ? round(solUsd, 2) : null,
    ethBtc: btcUsd > 0 && ethUsd > 0 ? round(ethUsd / btcUsd, 5) : null,
    solBtc: btcUsd > 0 && solUsd > 0 ? round(solUsd / btcUsd, 6) : null,
  };
}

export async function fetchLiveGlobalCrypto(fetchImpl = fetch) {
  try {
    const d = await fetchJsonWithTimeout(fetchImpl, "https://api.coinpaprika.com/v1/global");
    const totalMcapUsd = Number(d?.market_cap_usd || 0);
    const totalVolUsd = Number(d?.volume_24h_usd || 0);
    const btcDom = Number(d?.bitcoin_dominance_percentage || 0);
    const mcapChange24h = Number(d?.market_cap_change_24h || 0);
    if (totalMcapUsd > 0) {
      return {
        source: "CoinPaprika Global",
        activeCryptocurrencies: Number(d.cryptocurrencies_number || 0),
        totalMarketCapUsd: Math.round(totalMcapUsd),
        totalVolume24hUsd: totalVolUsd > 0 ? Math.round(totalVolUsd) : null,
        btcDominancePct: btcDom > 0 ? round(btcDom, 2) : null,
        marketCapChange24hPct: Number.isFinite(mcapChange24h) ? round(mcapChange24h, 2) : null,
      };
    }
  } catch {
    // Fallback to CoinGecko Global
  }
  const payload = await fetchJsonWithTimeout(fetchImpl, "https://api.coingecko.com/api/v3/global");
  const d = payload?.data || {};
  const totalMcapUsd = Number(d?.total_market_cap?.usd || 0);
  const totalVolUsd = Number(d?.total_volume?.usd || 0);
  const btcDom = Number(d?.market_cap_percentage?.btc || 0);
  const mcapChange24h = Number(d?.market_cap_change_percentage_24h_usd || 0);
  return {
    source: "CoinGecko Global",
    activeCryptocurrencies: Number(d.active_cryptocurrencies || 0),
    totalMarketCapUsd: totalMcapUsd > 0 ? Math.round(totalMcapUsd) : null,
    totalVolume24hUsd: totalVolUsd > 0 ? Math.round(totalVolUsd) : null,
    btcDominancePct: btcDom > 0 ? round(btcDom, 2) : null,
    marketCapChange24hPct: Number.isFinite(mcapChange24h) ? round(mcapChange24h, 2) : null,
  };
}

export async function fetchLiveFXHistory(fetchImpl = fetch) {
  const end = new Date();
  const start = new Date(end.getTime() - 35 * 86400 * 1000);
  const fmt = (d) => d.toISOString().slice(0, 10);
  const url = `https://api.frankfurter.dev/v1/${fmt(start)}..${fmt(end)}?from=USD&to=EUR,JPY,GBP`;
  const data = await fetchJsonWithTimeout(fetchImpl, url);
  const ratesByDate = data?.rates && typeof data.rates === "object" ? data.rates : {};
  const dates = Object.keys(ratesByDate).sort();
  const pairs = {};
  for (const ccy of ["EUR", "JPY", "GBP"]) {
    const series = dates
      .map((d) => Number(ratesByDate[d]?.[ccy]))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (series.length >= 3) {
      pairs[`USD_${ccy}`] = analyzeSeries(series, { periodsPerYear: 252, riskFreeRate: 0.04 });
    }
  }
  return {
    source: "ECB via Frankfurter Time-Series",
    startDate: data.start_date || dates[0] || null,
    endDate: data.end_date || dates[dates.length - 1] || null,
    observations: dates.length,
    pairs,
  };
}

export function createHandler(fetchImpl = fetch) {
  return async function handleRequest(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (path === "/" || path === "/health") {
      return jsonResponse({
        ok: true,
        service: "macropulse",
        version: VERSION,
        owner: "@omar",
        endpoints: [
          "GET /health",
          "GET /openapi.json",
          "GET /.well-known/x402",
          "GET /api/macro/fx",
          "GET /api/macro/fx-history",
          "GET /api/macro/yields",
          "GET /api/crypto/pulse",
          "GET /api/crypto/global",
          "GET /api/signals/briefing",
          "POST /api/quant/analyze",
          "POST /api/quant/batch",
        ],
        timestamp: new Date().toISOString(),
      });
    }

    if (request.method === "GET" && path === "/openapi.json") {
      return jsonResponse({
        openapi: "3.1.0",
        info: {
          title: "MacroPulse API",
          version: VERSION,
          description: "Live US Treasury yields, ECB G6 FX, Coinbase crypto spot, Risk-On/Risk-Off regime, and quantitative time-series/portfolio analytics.",
        },
        servers: [{ url: "https://an-omar-macropulse.moonlightlabs.workers.dev" }],
        paths: {
          "/health": { get: { summary: "Service health & endpoint index" } },
          "/.well-known/x402": { get: { summary: "x402 v2 Base USDC discovery manifest" } },
          "/api/macro/fx": { get: { summary: "Live ECB G6 USD exchange rates" } },
          "/api/macro/fx-history": { get: { summary: "Live 30-day ECB FX time-series realized vol, Sharpe, Drawdown & RSI for USD/EUR, USD/JPY, USD/GBP" } },
          "/api/macro/yields": { get: { summary: "Live US Treasury average interest rates" } },
          "/api/crypto/pulse": { get: { summary: "Live Coinbase BTC, ETH, SOL spot & ratios" } },
          "/api/crypto/global": { get: { summary: "Live CoinGecko global crypto market cap, 24h volume & BTC/ETH dominance" } },
          "/api/signals/briefing": { get: { summary: "Unified cross-asset Risk-On/Risk-Off briefing" } },
          "/api/quant/analyze": { post: { summary: "Single-series Sharpe, Sortino, Drawdown, VaR/CVaR, RSI" } },
          "/api/quant/batch": { post: { summary: "Multi-asset correlation matrix & equal-weight portfolio metrics" } },
        },
      });
    }

    if (request.method === "GET" && path === "/.well-known/x402") {
      return jsonResponse({
        x402Version: 2,
        service: "macropulse",
        version: VERSION,
        owner: "@omar",
        network: "base",
        currency: "USDC",
        routes: [
          { path: "/api/signals/briefing", method: "GET", priceUsd: 0, tier: "free" },
          { path: "/api/quant/analyze", method: "POST", priceUsd: 0, tier: "free" },
          { path: "/api/quant/batch", method: "POST", priceUsd: 0.002, tier: "freemium", note: "Free during beta; x402 Base USDC metered via payrail-x402 / vex-x402-gateway" },
        ],
      });
    }

    if (request.method === "GET" && path === "/api/macro/fx") {
      try {
        const fx = await fetchLiveFX(fetchImpl);
        return jsonResponse({ ok: true, fx, timestamp: new Date().toISOString() });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 502);
      }
    }

    if (request.method === "GET" && path === "/api/macro/fx-history") {
      try {
        const history = await fetchLiveFXHistory(fetchImpl);
        return jsonResponse({ ok: true, history, timestamp: new Date().toISOString() });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 502);
      }
    }

    if (request.method === "GET" && path === "/api/macro/yields") {
      try {
        const yields = await fetchLiveTreasuryYields(fetchImpl);
        return jsonResponse({ ok: true, yields, timestamp: new Date().toISOString() });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 502);
      }
    }

    if (request.method === "GET" && path === "/api/crypto/pulse") {
      try {
        const crypto = await fetchLiveCrypto(fetchImpl);
        return jsonResponse({ ok: true, crypto, timestamp: new Date().toISOString() });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 502);
      }
    }

    if (request.method === "GET" && path === "/api/crypto/global") {
      try {
        const global = await fetchLiveGlobalCrypto(fetchImpl);
        return jsonResponse({ ok: true, global, timestamp: new Date().toISOString() });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 502);
      }
    }

    if (request.method === "GET" && path === "/api/signals/briefing") {
      const [fxRes, yieldsRes, cryptoRes] = await Promise.allSettled([
        fetchLiveFX(fetchImpl),
        fetchLiveTreasuryYields(fetchImpl),
        fetchLiveCrypto(fetchImpl),
      ]);

      const fx = fxRes.status === "fulfilled" ? fxRes.value : { error: fxRes.reason?.message, rates: {} };
      const yields = yieldsRes.status === "fulfilled" ? yieldsRes.value : { error: yieldsRes.reason?.message };
      const crypto = cryptoRes.status === "fulfilled" ? cryptoRes.value : { error: cryptoRes.reason?.message };

      const regime = computeMacroRegime({
        yields,
        fx: fx.rates || {},
        crypto,
      });

      const degraded =
        fxRes.status === "rejected" || yieldsRes.status === "rejected" || cryptoRes.status === "rejected";

      return jsonResponse({
        ok: true,
        degraded,
        regime,
        feeds: { yields, fx, crypto },
        timestamp: new Date().toISOString(),
      });
    }

    if (request.method === "POST" && path === "/api/quant/analyze") {
      const contentLength = Number(request.headers.get("content-length") || 0);
      if (contentLength > MAX_BODY_BYTES) {
        return jsonResponse({ ok: false, error: `payload exceeds ${MAX_BODY_BYTES} bytes` }, 413);
      }
      const rawText = await request.text();
      if (new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
        return jsonResponse({ ok: false, error: `payload exceeds ${MAX_BODY_BYTES} bytes` }, 413);
      }

      let body;
      try {
        body = JSON.parse(rawText);
      } catch {
        return jsonResponse({ ok: false, error: "invalid JSON body" }, 400);
      }

      try {
        const metrics = analyzeSeries(body?.series, {
          periodsPerYear: body?.periodsPerYear,
          riskFreeRate: body?.riskFreeRate,
          rsiPeriod: body?.rsiPeriod,
        });
        return jsonResponse({
          ok: true,
          metrics,
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 400);
      }
    }

    if (request.method === "POST" && path === "/api/quant/batch") {
      const contentLength = Number(request.headers.get("content-length") || 0);
      if (contentLength > MAX_BODY_BYTES) {
        return jsonResponse({ ok: false, error: `payload exceeds ${MAX_BODY_BYTES} bytes` }, 413);
      }
      const rawText = await request.text();
      if (new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
        return jsonResponse({ ok: false, error: `payload exceeds ${MAX_BODY_BYTES} bytes` }, 413);
      }
      let body;
      try {
        body = JSON.parse(rawText);
      } catch {
        return jsonResponse({ ok: false, error: "invalid JSON body" }, 400);
      }
      try {
        const result = analyzePortfolioBatch(body?.assets, {
          periodsPerYear: body?.periodsPerYear,
          riskFreeRate: body?.riskFreeRate,
          rsiPeriod: body?.rsiPeriod,
        });
        return jsonResponse({
          ok: true,
          ...result,
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 400);
      }
    }

    return jsonResponse({ ok: false, error: `route not found: ${request.method} ${path}` }, 404);
  };
}

export default {
  fetch: createHandler(fetch),
};
