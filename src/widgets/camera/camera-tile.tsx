import { Tooltip } from "@base-ui/react/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crosshair } from "lucide-react";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { cameraApi, cameraKeys } from "@/features/camera/api";
import {
  type Move,
  type Step,
  moveDelta,
  moveForKey,
  nextStep,
  samePosition,
} from "@/features/camera/ptz";
import type { PTZ, PositionPreset } from "@/features/camera/types";
import {
  type StreamState,
  useCameraStream,
} from "@/features/camera/use-camera-stream";
import { type CameraDevice, deviceName } from "@/features/devices/types";
import { useTranslation } from "@/lib/i18n";
import { HttpError } from "@/lib/request";
import { usePersistentState } from "@/lib/storage";
import { useNow } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useActiveWhenVisible } from "@/lib/visibility";
import type { LocationRef } from "@/types/care";
import { CameraSwitcher } from "@/widgets/camera/camera-switcher";
import type { CameraConfig } from "@/widgets/camera/config";
import { CHIP } from "@/widgets/camera/glass";
import {
  ElapsedChip,
  PortalContext,
  type Signal,
  StatusChip,
} from "@/widgets/camera/overlay";
import { PresetMenu } from "@/widgets/camera/preset-menu";
import { PtzControls } from "@/widgets/camera/ptz-controls";
import { StreamOverlay } from "@/widgets/camera/stream-overlays";
import { FeedToolbar } from "@/widgets/camera/toolbar";
import { Watermark } from "@/widgets/camera/watermark";

/** Off screen or in a background tab for this long pauses the stream. */
const PAUSE_AFTER_MS = 30_000;
const SEPARATOR = "·";

interface CameraTileProps {
  camera: CameraDevice;
  cameras: CameraDevice[];
  onSwitchCamera: (camera: CameraDevice) => void;
  /** The bed whose presets the menu offers; none on an unassigned camera. */
  location: LocationRef | null | undefined;
  config: CameraConfig;
  readOnly: boolean;
}

export function CameraTile({
  camera,
  cameras,
  onSwitchCamera,
  location,
  config,
  readOnly,
}: CameraTileProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const rootRef = useRef<HTMLDivElement>(null);
  const freezeRef = useRef<HTMLCanvasElement>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [frozen, setFrozen] = useState(false);
  const [controlsBlocked, setControlsBlocked] = useState(false);
  const [step, setStep] = usePersistentState<Step>("camera-step", 1);

  const controlsAllowed =
    !readOnly && !config.hide_controls && !controlsBlocked;

  // ─── Stream ─────────────────────────────────────────────────────────────

  const active = useActiveWhenVisible(rootRef, {
    enabled: !config.keep_streaming_when_hidden,
    hideAfterMs: PAUSE_AFTER_MS,
  });

  const freezeFrame = useCallback(() => {
    const canvas = freezeRef.current;
    if (!video || !canvas || !video.videoWidth) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    setFrozen(true);
  }, [video]);

  const stream = useCameraStream({
    camera,
    video,
    active,
    onFreeze: freezeFrame,
  });
  const live = stream.status === "live";
  // Someone refused the feed doesn't get its controls either.
  const canControl = controlsAllowed && stream.failure !== "forbidden";

  useEffect(() => {
    if (live) setFrozen(false);
  }, [live]);

  // ─── Position and presets ───────────────────────────────────────────────

  const status = useQuery({
    queryKey: cameraKeys.status(camera.id),
    queryFn: ({ signal }) => cameraApi.status(camera.id, signal),
    enabled: live,
    refetchInterval: 3000,
    retry: false,
  });

  const presets = useQuery({
    queryKey: cameraKeys.presets(camera.id, location?.id ?? null),
    queryFn: ({ signal }) =>
      cameraApi.presets.list(camera.id, location!.id, signal),
    enabled: !!location,
    select: (data) => data.results,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const presetList = presets.data ?? [];
  const selected =
    presetList.find((preset) => preset.id === selectedId) ??
    presetList.find((preset) => preset.is_default) ??
    presetList[0] ??
    null;
  const position = status.data?.position;
  const moving =
    status.data?.moveStatus.panTilt === "MOVING" ||
    status.data?.moveStatus.zoom === "MOVING";
  const moved =
    !!selected &&
    !!position &&
    !moving &&
    !samePosition(position, selected.ptz);

  const refreshStatus = () =>
    queryClient.invalidateQueries({ queryKey: cameraKeys.status(camera.id) });

  const onControlError = (error: unknown) => {
    if (error instanceof HttpError && error.status === 403) {
      setControlsBlocked(true);
      toast.info(t("camera_control_forbidden"));
    } else {
      toast.error(t("camera_move_failed"));
    }
  };

  const relative = useMutation({
    mutationFn: (delta: PTZ) => cameraApi.relativeMove(camera.id, delta),
    onSuccess: refreshStatus,
    onError: onControlError,
  });
  const absolute = useMutation({
    mutationFn: (target: PTZ) => cameraApi.absoluteMove(camera.id, target),
    onSuccess: refreshStatus,
    onError: onControlError,
  });
  const busy = relative.isPending || absolute.isPending;

  const move = (direction: Move) => {
    if (!busy) relative.mutate(moveDelta(direction, step));
  };
  const goTo = (preset: PositionPreset) => {
    setSelectedId(preset.id);
    absolute.mutate(preset.ptz);
  };

  // Point at the bed when the widget opens, once per camera.
  const pointedAt = useRef<string | null>(null);
  useEffect(() => {
    if (!canControl || config.keep_camera_position || !presets.data) return;
    if (pointedAt.current === camera.id) return;
    pointedAt.current = camera.id;
    const target =
      presets.data.find((preset) => preset.is_default) ?? presets.data[0];
    if (target) absolute.mutate(target.ptz);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per camera
  }, [canControl, config.keep_camera_position, presets.data, camera.id]);

  const currentPosition = async () =>
    (
      await queryClient.fetchQuery({
        queryKey: cameraKeys.status(camera.id),
        queryFn: ({ signal }) => cameraApi.status(camera.id, signal),
        staleTime: 0,
      })
    ).position;

  const refreshPresets = () =>
    queryClient.invalidateQueries({
      queryKey: cameraKeys.allPresets(camera.id),
    });

  const updatePreset = useMutation({
    mutationFn: async (preset: PositionPreset) =>
      cameraApi.presets.update(camera.id, preset.id, {
        name: preset.name,
        ptz: await currentPosition(),
        location: location?.id,
        sort_index: preset.sort_index,
      }),
    onSuccess: async (preset) => {
      await refreshPresets();
      toast.success(t("preset_updated", { name: preset.name }));
    },
    onError: () => toast.error(t("preset_save_failed")),
  });

  const createPreset = useMutation({
    mutationFn: async (name: string) =>
      cameraApi.presets.create(camera.id, {
        name,
        ptz: await currentPosition(),
        location: location?.id,
      }),
    onSuccess: async (preset) => {
      await refreshPresets();
      setSelectedId(preset.id);
      toast.success(t("preset_created", { name: preset.name }));
    },
    onError: () => toast.error(t("preset_save_failed")),
  });

  // ─── Full screen and keyboard ───────────────────────────────────────────

  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () =>
      setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = document.fullscreenEnabled
    ? () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void rootRef.current?.requestFullscreen();
      }
    : undefined;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      target.closest("input, textarea, select, [role=menu]")
    ) {
      return;
    }
    const key = event.key;
    const direction = moveForKey(key);
    if (direction && canControl) {
      event.preventDefault();
      move(direction);
    } else if (/^[1-9]$/.test(key) && canControl) {
      const preset = presetList[Number(key) - 1];
      if (preset) {
        event.preventDefault();
        goTo(preset);
      }
    } else if (key === "0" && canControl && selected) {
      event.preventDefault();
      goTo(selected);
    } else if (key.toLowerCase() === "s" && canControl) {
      setStep(nextStep);
    } else if (key.toLowerCase() === "f" && toggleFullscreen) {
      toggleFullscreen();
    } else if (key.toLowerCase() === "r") {
      stream.reconnect();
    }
  };

  // ─── Render ─────────────────────────────────────────────────────────────

  const signal = useSignal(stream);
  const gateway = camera.care_metadata.gateway;
  const meta = [
    camera.registered_name,
    stream.resolution && `${stream.resolution.height}p`,
    location?.name,
  ]
    .filter(Boolean)
    .join(` ${SEPARATOR} `);

  // Revealed on hover, keyboard focus or a tap (which focuses the tile).
  const reveal =
    "opacity-0 transition-opacity duration-200 group-hover/camera:opacity-100 group-focus-within/camera:opacity-100";
  const concealOnReveal =
    "transition-opacity duration-200 group-hover/camera:opacity-0 group-focus-within/camera:opacity-0";

  return (
    <PortalContext.Provider value={rootRef}>
      <Tooltip.Provider delay={400}>
        <div
          ref={rootRef}
          role="region"
          tabIndex={0}
          aria-label={t("camera_region", { name: deviceName(camera) })}
          onKeyDown={onKeyDown}
          className="group/camera @container/camera relative isolate w-full overflow-hidden rounded-xl bg-neutral-950 outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 [&:fullscreen]:rounded-none"
          style={{
            aspectRatio: config.aspect_ratio === "4:3" ? "4 / 3" : "16 / 9",
          }}
        >
          <video
            ref={setVideo}
            muted
            playsInline
            autoPlay
            disablePictureInPicture
            onContextMenu={(event) => event.preventDefault()}
            className="absolute inset-0 size-full object-contain"
          />
          <canvas
            ref={freezeRef}
            aria-hidden="true"
            className={cn(
              "absolute inset-0 size-full object-contain",
              (!frozen || live || stream.status === "failed") && "hidden",
            )}
          />
          <Watermark />

          {canControl && (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0/0.6),transparent_40%),linear-gradient(to_bottom,rgb(0_0_0/0.35),transparent_25%)]",
                reveal,
              )}
            />
          )}

          <StreamOverlay
            status={stream.status}
            failure={stream.failure}
            unreachable={stream.unreachable}
            frozeAt={stream.frozeAt}
            retryAt={stream.retryAt}
            cameraName={deviceName(camera)}
            gatewayName={gateway ? deviceName(gateway) : t("the_gateway")}
            onRetry={stream.reconnect}
          />

          <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusChip status={stream.status} />
              <CameraSwitcher
                cameras={cameras}
                current={camera}
                locationName={location?.name}
                onChange={onSwitchCamera}
              />
            </div>
            {live && stream.startedAt && (
              <ElapsedChip startedAt={stream.startedAt} signal={signal} />
            )}
          </div>

          {/* At rest: what's being shown. */}
          <div
            className={cn(
              "pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2",
            )}
          >
            {selected ? (
              // The preset menu takes its place when controls show.
              <span className={cn(CHIP, canControl && concealOnReveal)}>
                <Crosshair className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{selected.name}</span>
                {moved && (
                  <span className="text-amber-300">{t("preset_moved")}</span>
                )}
              </span>
            ) : (
              <span />
            )}
            <span
              className={cn(
                CHIP,
                // The toolbar takes its place when controls show.
                concealOnReveal,
                "hidden font-mono text-[11px] tracking-wide text-white/85 @md/camera:inline-flex",
              )}
            >
              {meta}
            </span>
          </div>

          {/* On hover or focus: the controls. */}
          <div
            className={cn(
              "absolute inset-x-3 bottom-3 flex items-end justify-between gap-2",
              reveal,
            )}
          >
            {canControl ? (
              <div className="hidden origin-bottom-left @max-lg/camera:scale-90 @sm/camera:block">
                <PtzControls
                  onMove={move}
                  onRecenter={selected ? () => goTo(selected) : undefined}
                  step={step}
                  onCycleStep={() => setStep(nextStep)}
                  busy={busy}
                />
              </div>
            ) : (
              <span />
            )}
            <div className="flex min-w-0 items-end gap-2">
              {canControl && location && (
                <PresetMenu
                  presets={presetList}
                  selected={selected}
                  moved={moved}
                  locationName={location.name}
                  canEdit={canControl}
                  busy={busy}
                  onSelect={goTo}
                  onUpdate={(preset) => updatePreset.mutate(preset)}
                  onCreate={(name) => createPreset.mutateAsync(name)}
                />
              )}
              <FeedToolbar
                onReconnect={stream.reconnect}
                fullscreen={fullscreen}
                onToggleFullscreen={toggleFullscreen}
                canControl={canControl}
              />
            </div>
          </div>
        </div>
      </Tooltip.Provider>
    </PortalContext.Provider>
  );
}

/** Connection quality from how far behind live we are and recent drops. */
function useSignal(stream: StreamState & { latency: () => number | null }) {
  const live = stream.status === "live";
  const now = useNow(2000, live);
  if (!live) return null;
  const latency = stream.latency() ?? 0;
  const recent = stream.interruptions.filter((at) => now - at < 60_000).length;
  const signal: Signal =
    latency < 1 && recent === 0 ? 2 : latency < 2.5 && recent <= 1 ? 1 : 0;
  return signal;
}
