import { useCallback, useEffect, useRef, useState } from "react";

/** What a gateway's `/health/status` reports. */
export interface GatewayHealth {
  server: boolean;
  database: boolean;
}

export type ProbeResult =
  | { ok: true; health: GatewayHealth; latencyMs: number; at: number }
  | {
      ok: false;
      reason: "timeout" | "unreachable" | "http";
      status?: number;
      at: number;
    };

const TIMEOUT_MS = 5000;

export function gatewayUrl(endpoint: string, insecure: boolean) {
  return `${insecure ? "http" : "https"}://${endpoint.trim()}`;
}

/**
 * Asks the gateway, straight from the browser, whether it is up. This is
 * the same path the live streams take, so it also proves the browser can
 * reach it (TLS, CORS, firewalls).
 */
export async function probeGateway(
  endpoint: string,
  insecure: boolean,
): Promise<ProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = performance.now();
  try {
    const response = await fetch(
      `${gatewayUrl(endpoint, insecure)}/health/status`,
      { headers: { Accept: "application/json" }, signal: controller.signal },
    );
    const latencyMs = Math.round(performance.now() - started);
    if (!response.ok) {
      return {
        ok: false,
        reason: "http",
        status: response.status,
        at: Date.now(),
      };
    }
    const body = (await response.json()) as Partial<GatewayHealth>;
    return {
      ok: true,
      health: { server: !!body.server, database: !!body.database },
      latencyMs,
      at: Date.now(),
    };
  } catch {
    return {
      ok: false,
      reason: controller.signal.aborted ? "timeout" : "unreachable",
      at: Date.now(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface LatencyStats {
  current: number;
  avg: number;
  min: number;
  max: number;
  /** Standard deviation of the samples, in ms. */
  jitter: number;
}

export function latencyStats(samples: number[]): LatencyStats | null {
  if (samples.length === 0) return null;
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  const variance =
    samples.reduce((sum, value) => sum + (value - avg) ** 2, 0) /
    samples.length;
  return {
    current: samples[samples.length - 1],
    avg: Math.round(avg),
    min: Math.min(...samples),
    max: Math.max(...samples),
    jitter: Math.round(Math.sqrt(variance)),
  };
}

const MAX_SAMPLES = 40;
const MONITOR_INTERVAL_MS = 2000;

/**
 * Probes a gateway once on demand, or repeatedly while monitoring, keeping
 * recent latency samples for a sparkline.
 */
export function useGatewayProbe(endpoint: string | null, insecure: boolean) {
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [samples, setSamples] = useState<number[]>([]);
  const [checking, setChecking] = useState(false);
  const [monitoring, setMonitoring] = useState(false);
  const generation = useRef(0);

  const check = useCallback(async () => {
    if (!endpoint) return;
    const mine = generation.current;
    setChecking(true);
    const next = await probeGateway(endpoint, insecure);
    if (mine !== generation.current) return;
    setChecking(false);
    setResult(next);
    if (next.ok) {
      setSamples((prev) => [...prev, next.latencyMs].slice(-MAX_SAMPLES));
    }
  }, [endpoint, insecure]);

  // A different gateway starts from scratch.
  useEffect(() => {
    generation.current += 1;
    setResult(null);
    setSamples([]);
    setChecking(false);
    setMonitoring(false);
  }, [endpoint, insecure]);

  useEffect(() => {
    if (!monitoring) return;
    void check();
    const id = setInterval(() => void check(), MONITOR_INTERVAL_MS);
    return () => clearInterval(id);
  }, [monitoring, check]);

  return {
    result,
    samples,
    stats: latencyStats(samples),
    checking,
    monitoring,
    check,
    setMonitoring,
  };
}
