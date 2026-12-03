import type { PTZ } from "@/features/camera/types";

export type Move = "up" | "down" | "left" | "right" | "zoom_in" | "zoom_out";

/** Movement step divisors: 1× is a coarse nudge, 16× a fine one. */
export const STEPS = [1, 2, 4, 8, 16] as const;
export type Step = (typeof STEPS)[number];

const BASE_DELTA = 0.1;

/** The relative move for one press of a control at a given step. */
export function moveDelta(move: Move, step: Step): PTZ {
  const d = BASE_DELTA / step;
  return {
    x: move === "left" ? -d : move === "right" ? d : 0,
    y: move === "up" ? d : move === "down" ? -d : 0,
    zoom: move === "zoom_in" ? d : move === "zoom_out" ? -d : 0,
  };
}

export const nextStep = (step: Step): Step =>
  STEPS[(STEPS.indexOf(step) + 1) % STEPS.length];

/** Positions closer than this are the same view (ONVIF rounding noise). */
const TOLERANCE = 0.005;

export function samePosition(a: PTZ, b: PTZ, tolerance = TOLERANCE) {
  return (
    Math.abs(a.x - b.x) <= tolerance &&
    Math.abs(a.y - b.y) <= tolerance &&
    Math.abs(a.zoom - b.zoom) <= tolerance
  );
}

/** Keyboard shortcuts while the feed has focus. */
export function moveForKey(key: string): Move | null {
  switch (key) {
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    case "ArrowLeft":
      return "left";
    case "ArrowRight":
      return "right";
    case "+":
    case "=":
      return "zoom_in";
    case "-":
    case "_":
      return "zoom_out";
    default:
      return null;
  }
}
