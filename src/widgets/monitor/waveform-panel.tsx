import { Activity, ChevronDown } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { getFeed } from "@/features/monitor/feed";
import type { Vitals } from "@/features/monitor/vitals";
import {
  PREFERRED_ECG_LEADS,
  type WaveChannel,
  toChunk,
} from "@/features/monitor/waveform/channel";
import {
  type LaneSpec,
  MM_PER_SECOND_25,
  type WaitingMap,
  WaveformRenderer,
} from "@/features/monitor/waveform/renderer";
import { useTranslation } from "@/lib/i18n";
import { usePersistentState } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/widgets/monitor/format";

/** Trace colours as utility classes, read back at runtime so CARE's
 *  colour-blind themes recolour the canvas too. Match the vitals tiles. */
const COLOR_CLASS: Record<WaveChannel, string> = {
  ecg: "text-emerald-400",
  pleth: "text-cyan-400",
  resp: "text-amber-400",
};

/** Respiration is swept at half speed so a breath fits on screen. */
const SPEED: Record<WaveChannel, number> = {
  ecg: MM_PER_SECOND_25,
  pleth: MM_PER_SECOND_25,
  resp: MM_PER_SECOND_25 / 2,
};

const LANE_HEIGHT_PX = 76;
/** A lane says it's waiting only after this long, so brief gaps don't flash. */
const WAITING_GRACE_MS = 1500;

interface WaveformSectionProps {
  url: string;
  channels: WaveChannel[];
  vitals: Vitals;
  /** The feed is live; otherwise the panel dims. */
  live: boolean;
}

interface WaveformPanelProps extends WaveformSectionProps {
  /** Edge to edge, for a widget whose body is the panel itself. */
  flush?: boolean;
}

/**
 * A "Waveforms" disclosure for the monitor's device page, under its
 * vitals. Each viewer can collapse it, and collapsed means nothing is drawn.
 */
export function WaveformSection({
  url,
  channels,
  vitals,
  live,
}: WaveformSectionProps) {
  const { t } = useTranslation();
  const panelId = useId();
  const [open, setOpen] = usePersistentState("monitor-waveforms-open", true);
  const names = channels.map((channel) => t(`wave_${channel}`)).join(" · ");

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-sm font-semibold text-muted-foreground outline-ring hover:bg-muted-background focus-visible:outline-2"
      >
        <span className="inline-flex items-center gap-2">
          <Activity className="size-4" aria-hidden="true" />
          {t("waveforms")}
        </span>
        <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-soft-foreground">
          <span className="truncate">
            {open ? names : t("waveforms_collapsed")}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </span>
      </button>
      {open && (
        <div id={panelId} className="pt-1">
          <WaveformPanel
            url={url}
            channels={channels}
            vitals={vitals}
            live={live}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Live traces swept over dark ECG paper, one lane per channel, each with its
 * current value. Draws only while on screen in a visible tab.
 */
export function WaveformPanel({
  url,
  channels,
  vitals,
  live,
  flush,
}: WaveformPanelProps) {
  const { t, i18n } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const swatchRefs = useRef<Partial<Record<WaveChannel, HTMLElement | null>>>(
    {},
  );
  const rendererRef = useRef<WaveformRenderer | null>(null);
  const leadRef = useRef<string | null>(null);
  const [lead, setLead] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<WaitingMap>({});
  const channelKey = channels.join(",");

  // One renderer for the panel's lifetime.
  useLayoutEffect(() => {
    const renderer = new WaveformRenderer(canvasRef.current!, setWaiting);
    rendererRef.current = renderer;
    return () => {
      renderer.stop();
      rendererRef.current = null;
    };
  }, []);

  // Lanes and their (theme-resolved) colours.
  useLayoutEffect(() => {
    const renderer = rendererRef.current;
    const container = containerRef.current;
    if (!renderer || !container) return;
    const lanes: LaneSpec[] = channels.map((channel) => ({
      channel,
      pxPerSecond: SPEED[channel],
    }));
    const colors: Partial<Record<WaveChannel, string>> = {};
    for (const channel of channels) {
      const swatch = swatchRefs.current[channel];
      if (swatch) colors[channel] = getComputedStyle(swatch).color;
    }
    renderer.setLanes(lanes, colors);
    const { width, height } = container.getBoundingClientRect();
    renderer.resize(width, height, window.devicePixelRatio || 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- channelKey stands for channels
  }, [channelKey]);

  // Follow the panel's size.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      rendererRef.current?.resize(width, height, window.devicePixelRatio || 1);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Draw only while on screen and the tab is visible.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let onScreen = true;
    const update = () => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      if (onScreen && document.visibilityState === "visible") renderer.start();
      else renderer.stop();
    };
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    observer.observe(container);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      rendererRef.current?.stop();
    };
  }, []);

  // Feed waveform chunks into the renderer, keeping to one ECG lead.
  useEffect(() => {
    return getFeed(url).onWaveforms((batch) => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      for (const observation of batch) {
        const chunk = toChunk(observation);
        if (!chunk) continue;
        if (chunk.channel === "ecg") {
          const current = leadRef.current;
          const better =
            current !== null &&
            !PREFERRED_ECG_LEADS.has(current) &&
            PREFERRED_ECG_LEADS.has(chunk.wave);
          if (current === null || better) {
            if (better) renderer.resetChannel("ecg");
            leadRef.current = chunk.wave;
            setLead(chunk.wave);
          } else if (chunk.wave !== current) {
            continue;
          }
        }
        renderer.push(chunk);
      }
    });
  }, [url]);

  const num = (value: number | null | undefined) =>
    formatNumber(value, i18n.language);
  const laneValue: Record<WaveChannel, string | null> = {
    ecg: num(vitals.hr?.value ?? vitals.pr?.value),
    pleth: num(vitals.spo2?.value),
    resp: num(vitals.rr?.value),
  };
  const laneName = (channel: WaveChannel) =>
    channel === "ecg" && lead
      ? t("wave_ecg_lead", { lead: lead.replace(/^Lead /, "") })
      : t(`wave_${channel}`);

  return (
    <div
      role="group"
      aria-label={t("live_waveforms")}
      className={cn(
        "overflow-hidden bg-[#0a0f14]",
        !flush && "rounded-lg border border-neutral-800",
      )}
    >
      <div
        ref={containerRef}
        className="teleicu-ecg-paper relative"
        style={{ height: channels.length * LANE_HEIGHT_PX }}
      >
        {/* Not live: dim the traces and values, not the paper, so the
            panel stays dark. */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={cn(
            "absolute inset-0 size-full transition-opacity duration-300",
            !live && "opacity-50",
          )}
        />
        <div
          className={cn(
            "pointer-events-none absolute inset-0 flex flex-col transition-opacity duration-300",
            !live && "opacity-60",
          )}
        >
          {channels.map((channel) => (
            <div
              key={channel}
              className="relative flex-1 border-b border-white/5 last:border-b-0"
            >
              <span
                ref={(element) => {
                  swatchRefs.current[channel] = element;
                }}
                className={cn(
                  "absolute top-1.5 left-2.5 text-xs font-semibold [text-shadow:0_0_6px_#0a0f14]",
                  COLOR_CLASS[channel],
                )}
              >
                {laneName(channel)}
              </span>
              {laneValue[channel] && (
                <span
                  className={cn(
                    "absolute top-1 right-2.5 text-lg leading-none font-semibold tabular-nums [text-shadow:0_0_6px_#0a0f14]",
                    COLOR_CLASS[channel],
                  )}
                >
                  {laneValue[channel]}
                </span>
              )}
              <WaitingLabel
                waiting={!!waiting[channel]}
                label={t("waveform_waiting", { wave: laneName(channel) })}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 bg-[#0a0f14] px-2.5 py-1.5 text-[11px] text-neutral-400">
        <span>{t("sweep_speed")}</span>
        {channels.includes("resp") && <span>{t("sweep_speed_resp")}</span>}
      </div>
    </div>
  );
}

function WaitingLabel({ waiting, label }: { waiting: boolean; label: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), WAITING_GRACE_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  if (!visible) return null;
  return (
    <span className="absolute inset-0 flex items-center justify-center">
      <span className="rounded-md bg-[#0a0f14]/90 px-2 py-0.5 text-xs text-neutral-300 ring-1 ring-white/10">
        {label}
      </span>
    </span>
  );
}
