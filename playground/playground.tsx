import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Component, type ReactNode, Suspense, useState } from "react";

import type { EncounterRead, EncounterWidgetProps } from "@/types/care";

import manifest from "@/manifest";

const MOCK = () => window.CARE_API_URL ?? "";

const encounter: EncounterRead = {
  id: "enc-1",
  status: "in_progress",
  facility: { id: "fac-1", name: "Demo hospital" },
  current_location: { id: "loc-icu-04", name: "ICU-04" },
};

const SCENARIOS = [
  "normal",
  "tachycardia",
  "desaturation",
  "leads_off",
  "silent",
  "monitor_offline",
  "disconnect",
  "unlink",
  "link",
  "no_gateway",
  "gateway",
  "camera_ok",
  "camera_drop",
  "camera_offline",
  "camera_forbidden",
  "two_cameras",
  "one_camera",
] as const;

type WidgetKey = keyof typeof manifest.encounterWidgets;

export function Playground() {
  const queryClient = useQueryClient();
  const [readOnly, setReadOnly] = useState(false);
  const [monitorConfig, setMonitorConfig] = useState<Record<string, unknown>>(
    {},
  );
  const [cameraConfig, setCameraConfig] = useState<Record<string, unknown>>({});

  const mock = useQuery({
    queryKey: ["playground", "mock"],
    queryFn: async () => {
      const res = await fetch(`${MOCK()}/__mock/state`);
      return (await res.json()) as {
        scenario: string;
        monitorLinked: boolean;
        clients: number;
      };
    },
    refetchInterval: 2000,
    retry: false,
  });

  const runScenario = async (name: string) => {
    await fetch(`${MOCK()}/__mock/scenario/${name}`, { method: "POST" });
    await queryClient.invalidateQueries();
  };

  return (
    <div className="min-h-screen bg-soft-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <div>
            <p className="text-xs font-medium text-soft-foreground">
              care_teleicu_devices_fe
            </p>
            <h1 className="text-lg font-semibold">Playground</h1>
          </div>
          <span
            className={
              mock.isSuccess
                ? "rounded-md bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-900"
                : "rounded-md bg-red-100 px-2 py-0.5 text-xs font-medium text-red-900"
            }
          >
            {mock.isSuccess
              ? `mock: ${mock.data.scenario} · ${mock.data.clients} socket(s) · monitor ${mock.data.monitorLinked ? "linked" : "unlinked"}`
              : "mock server not running (npm run mock)"}
          </span>
          <div className="flex flex-wrap gap-1">
            {SCENARIOS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => runScenario(name)}
                className="rounded-md border border-border bg-background px-2 py-1 text-xs font-medium hover:bg-muted"
              >
                {name}
              </button>
            ))}
          </div>
          <label className="ml-auto flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(e) => setReadOnly(e.target.checked)}
            />
            Read-only viewer
          </label>
        </div>
        <div className="mx-auto flex max-w-[1400px] flex-wrap gap-x-6 gap-y-1 px-6 pb-3 text-sm">
          <ConfigToggles
            label="Monitor"
            config={monitorConfig}
            onChange={setMonitorConfig}
            booleans={["show_waveforms"]}
          />
          <ConfigToggles
            label="Camera"
            config={cameraConfig}
            onChange={setCameraConfig}
            booleans={[
              "show_controls",
              "move_to_preset_on_open",
              "pause_when_hidden",
            ]}
          />
        </div>
      </header>

      <main className="@container mx-auto max-w-[1400px] p-6">
        <div className="grid grid-cols-1 items-start gap-3 @4xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div className="min-w-0 space-y-3">
            <Widget
              name="bedside_monitor"
              config={monitorConfig}
              readOnly={readOnly}
            />
          </div>
          <div className="min-w-0 space-y-3">
            <Widget name="camera" config={cameraConfig} readOnly={readOnly} />
          </div>
        </div>
      </main>
    </div>
  );
}

function ConfigToggles({
  label,
  config,
  onChange,
  booleans,
}: {
  label: string;
  config: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  booleans: string[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="font-semibold text-soft-foreground">{label}</span>
      {booleans.map((key) => (
        <label key={key} className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={
              config[key] === undefined
                ? key !== "show_waveforms"
                : !!config[key]
            }
            onChange={(e) => onChange({ ...config, [key]: e.target.checked })}
          />
          <code className="text-xs">{key}</code>
        </label>
      ))}
    </div>
  );
}

/** Mounts a widget the way CARE's WorkspaceWidget does. */
function Widget({
  name,
  config,
  readOnly,
}: {
  name: WidgetKey;
  config: Record<string, unknown>;
  readOnly: boolean;
}) {
  const { component: WidgetComponent } = manifest.encounterWidgets[name];
  const props: EncounterWidgetProps = {
    patientId: "pat-1",
    encounterId: encounter.id,
    encounter,
    facilityId: encounter.facility.id,
    config,
    readOnly,
  };
  return (
    <div className="@container/encounter-widget min-w-0">
      <ErrorBoundary key={JSON.stringify(config)} name={name}>
        <Suspense
          fallback={
            <div className="h-40 w-full animate-pulse rounded-xl bg-muted" />
          }
        >
          <WidgetComponent {...props} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

class ErrorBoundary extends Component<
  { name: string; children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <strong>{this.props.name}</strong> crashed: {this.state.error.message}
        </div>
      );
    }
    return this.props.children;
  }
}
