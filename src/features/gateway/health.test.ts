import assert from "node:assert/strict";
import { test } from "node:test";

import { gatewayUrl, latencyStats } from "@/features/gateway/health";

import { gatewayIdOf } from "@/devices/gateway-id";

test("gateway URLs follow the insecure flag", () => {
  assert.equal(gatewayUrl(" gw.icu.example ", false), "https://gw.icu.example");
  assert.equal(gatewayUrl("10.0.0.5:8090", true), "http://10.0.0.5:8090");
});

test("latency stats summarise the samples", () => {
  assert.equal(latencyStats([]), null);
  assert.deepEqual(latencyStats([40, 60, 50]), {
    current: 50,
    avg: 50,
    min: 40,
    max: 60,
    jitter: 8,
  });
});

test("gateway ids come from the read spec's object or the write spec's id", () => {
  assert.equal(gatewayIdOf({ id: "gw-1", registered_name: "GW" }), "gw-1");
  assert.equal(gatewayIdOf("gw-2"), "gw-2");
  assert.equal(gatewayIdOf(null), null);
  assert.equal(gatewayIdOf(""), null);
});
