import assert from "node:assert/strict";
import { test } from "node:test";

import type { GatewayDevice, MonitorDevice } from "@/features/devices/types";
import { monitorEndpoint } from "@/features/monitor/endpoint";

const gateway = (endpoint: string | null, insecure = false): GatewayDevice => ({
  id: "gw",
  registered_name: "GW",
  status: "active",
  availability_status: "available",
  care_type: "gateway",
  care_metadata: { endpoint_address: endpoint, insecure },
});

const monitor = (
  metadata: Partial<MonitorDevice["care_metadata"]>,
): MonitorDevice => ({
  id: "mon",
  registered_name: "Monitor",
  status: "active",
  availability_status: "available",
  care_type: "vitals-observation",
  care_metadata: {
    type: "HL7-Monitor",
    endpoint_address: "192.168.1.14",
    gateway: gateway("gw.icu.example"),
    ...metadata,
  },
});

test("secure gateways use wss and encode the monitor address", () => {
  assert.deepEqual(monitorEndpoint(monitor({}), "https:"), {
    kind: "ok",
    url: "wss://gw.icu.example/observations/192.168.1.14",
  });
});

test("insecure gateways use ws, except where the page forbids it", () => {
  const device = monitor({ gateway: gateway("10.0.0.5:8090", true) });
  assert.deepEqual(monitorEndpoint(device, "http:"), {
    kind: "ok",
    url: "ws://10.0.0.5:8090/observations/192.168.1.14",
  });
  assert.deepEqual(monitorEndpoint(device, "https:"), {
    kind: "insecure_blocked",
    gateway: "10.0.0.5:8090",
  });
  const loopback = monitor({ gateway: gateway("localhost:9000", true) });
  assert.equal(monitorEndpoint(loopback, "https:").kind, "ok");
});

test("missing configuration is reported, not guessed", () => {
  assert.equal(monitorEndpoint(monitor({ gateway: null })).kind, "no_gateway");
  assert.equal(
    monitorEndpoint(monitor({ gateway: gateway(null) })).kind,
    "no_gateway",
  );
  assert.equal(
    monitorEndpoint(monitor({ endpoint_address: null })).kind,
    "no_address",
  );
  assert.deepEqual(monitorEndpoint(monitor({ type: "Ventilator" })), {
    kind: "unsupported",
    type: "Ventilator",
  });
});
