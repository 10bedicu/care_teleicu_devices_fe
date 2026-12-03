import { type RefObject, useEffect, useState } from "react";

/**
 * Whether an element is on screen in a visible tab. Turning true is
 * immediate; turning false waits `hideAfterMs` so a quick scroll or tab
 * switch doesn't tear down an expensive stream.
 */
export function useActiveWhenVisible(
  ref: RefObject<Element | null>,
  {
    enabled = true,
    hideAfterMs = 0,
  }: { enabled?: boolean; hideAfterMs?: number },
) {
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!enabled) {
      setActive(true);
      return;
    }
    const element = ref.current;
    if (!element) return;
    let onScreen = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const update = () => {
      const visible = onScreen && document.visibilityState === "visible";
      if (timer) clearTimeout(timer);
      timer = null;
      if (visible) setActive(true);
      else if (hideAfterMs <= 0) setActive(false);
      else timer = setTimeout(() => setActive(false), hideAfterMs);
    };
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [ref, enabled, hideAfterMs]);

  return active;
}
