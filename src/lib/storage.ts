import { useCallback, useState } from "react";

const PREFIX = "teleicu:";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private windows and full quotas: the preference just won't stick.
  }
}

/**
 * Per-browser UI preference (a collapsed panel, a chosen camera). Never use
 * it for anything that must reach other people or survive a cleared browser.
 */
export function usePersistentState<T>(key: string | undefined, initial: T) {
  const [value, setValue] = useState<T>(() =>
    key ? read(key, initial) : initial,
  );
  const update = useCallback(
    (next: T | ((previous: T) => T)) => {
      setValue((previous) => {
        const resolved =
          typeof next === "function"
            ? (next as (previous: T) => T)(previous)
            : next;
        if (key) write(key, resolved);
        return resolved;
      });
    },
    [key],
  );
  return [value, update] as const;
}
