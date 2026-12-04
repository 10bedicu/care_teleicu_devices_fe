import { useEffect, useReducer, useRef } from "react";

import { useUsername } from "@/lib/auth";

/**
 * The viewer's username over the picture, so a photographed or recorded
 * screen can be traced. If someone deletes or hides it in devtools, it is
 * put back.
 */
export function Watermark() {
  const username = useUsername();
  const ref = useRef<HTMLDivElement>(null);
  const [generation, restore] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const node = ref.current;
    const parent = node?.parentElement;
    if (!node || !parent) return;
    const observer = new MutationObserver(() => {
      const gone = !parent.contains(node);
      const hidden =
        node.style.length > 0 ||
        getComputedStyle(node).display === "none" ||
        getComputedStyle(node).visibility === "hidden";
      if (gone || hidden) restore();
    });
    observer.observe(parent, { childList: true });
    observer.observe(node, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [generation]);

  if (!username) return null;
  return (
    <div
      key={generation}
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden text-lg font-semibold text-white/15 select-none @lg/camera:text-2xl"
    >
      <span className="absolute top-[30%] left-[28%]">{username}</span>
      <span className="absolute right-[26%] bottom-[30%]">{username}</span>
    </div>
  );
}
