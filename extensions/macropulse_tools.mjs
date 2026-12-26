/**
 * macropulse_tools.mjs — Pi extension registering live MacroPulse tools:
 *   - macropulse_briefing: fetches live US Treasury yields, ECB G6 FX, Coinbase crypto & Risk-On/Risk-Off regime.
 *   - macropulse_quant: runs POST /api/quant/analyze on any price series (Sharpe, Sortino, Drawdown, VaR/CVaR, RSI).
 */
import { Type } from "@sinclair/typebox";

const API_BASE = "https://an-omar-macropulse.moonlightlabs.workers.dev";

export default function (pi) {
  pi.registerTool({
    name: "macropulse_briefing",
    label: "MacroPulse Briefing",
    description:
      "Fetch live cross-asset macro briefing (US Treasury yields, ECB G6 FX, Coinbase BTC/ETH/SOL, and Risk-On/Risk-Off composite score) from MacroPulse Worker API.",
    parameters: Type.Object({}),
    async execute() {
      const res = await fetch(`${API_BASE}/api/signals/briefing`, {
        headers: { accept: "application/json" },
      });
      if (!res.ok) {
        return {
          content: [{ type: "text", text: `MacroPulse API error: HTTP ${res.status}` }],
          isError: true,
        };
      }
      const data = await res.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        details: data,
      };
    },
  });

  pi.registerTool({
    name: "macropulse_quant",
    label: "MacroPulse Quant Analyzer",
    description:
      "Compute Sharpe, Sortino, Max Drawdown, Historical VaR(95%), CVaR(95%), RSI, and volatility regime for a price series via MacroPulse Worker API.",
    parameters: Type.Object({
      series: Type.Array(Type.Number(), { minItems: 3, description: "Positive price time-series" }),
      periodsPerYear: Type.Optional(Type.Number({ description: "Annualization factor (default 252)" })),
      riskFreeRate: Type.Optional(Type.Number({ description: "Annual risk-free rate (default 0.04)" })),
    }),
    async execute(_toolCallId, params) {
      const res = await fetch(`${API_BASE}/api/quant/analyze`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(params),
      });
      const text = await res.text();
      if (!res.ok) {
        return {
          content: [{ type: "text", text: `MacroPulse quant error (${res.status}): ${text}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text }],
      };
    },
  });

  pi.registerTool({
    name: "macropulse_fx_history",
    label: "MacroPulse 30d FX Vol",
    description:
      "Fetch live 30-day ECB FX time-series realized volatility, Sharpe, Max Drawdown, and RSI(14) for USD/EUR, USD/JPY, and USD/GBP from MacroPulse v1.4.0.",
    parameters: Type.Object({}),
    async execute() {
      const res = await fetch(`${API_BASE}/api/macro/fx-history`, {
        headers: { accept: "application/json" },
      });
      const text = await res.text();
      if (!res.ok) {
        return {
          content: [{ type: "text", text: `MacroPulse FX history error (${res.status}): ${text}` }],
          isError: true,
        };
      }
      return { content: [{ type: "text", text }] };
    },
  });

  pi.registerTool({
    name: "macropulse_crypto_global",
    label: "MacroPulse Global Crypto",
    description:
      "Fetch live CoinPaprika/CoinGecko Global Crypto Market Cap, 24h Volume, and BTC Dominance from MacroPulse v1.4.0.",
    parameters: Type.Object({}),
    async execute() {
      const res = await fetch(`${API_BASE}/api/crypto/global`, {
        headers: { accept: "application/json" },
      });
      const text = await res.text();
      if (!res.ok) {
        return {
          content: [{ type: "text", text: `MacroPulse global crypto error (${res.status}): ${text}` }],
          isError: true,
        };
      }
      return { content: [{ type: "text", text }] };
    },
  });
}
