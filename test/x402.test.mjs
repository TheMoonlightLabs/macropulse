import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { handleX402Route } from "../src/x402.js";

describe("macropulse x402 /api/quant/batch", () => {
  it("serves /.well-known/x402 discovery manifest", async () => {
    const res = await handleX402Route(new Request("https://macropulse.example/.well-known/x402"));
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.x402Version, 2);
    assert.equal(data.routes[0].path, "/api/quant/batch");
    assert.equal(data.routes[0].priceUsd, 0.005);
  });

  it("gates POST /api/quant/batch with HTTP 402 + PAYMENT-REQUIRED", async () => {
    const res = await handleX402Route(
      new Request("https://macropulse.example/api/quant/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbols: ["BTC-USD", "ETH-USD"] }),
      })
    );
    assert.equal(res.status, 402);
    const hdr = res.headers.get("PAYMENT-REQUIRED");
    assert.ok(hdr);
    const decoded = JSON.parse(Buffer.from(hdr, "base64").toString("utf8"));
    assert.equal(decoded.accepts[0].amount, "5000");
  });
});
