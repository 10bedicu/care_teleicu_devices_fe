import { useCallback, useState, useSyncExternalStore } from "react";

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

/*
 * One value per key for the whole page, so two widgets reading the same
 * preference (the vitals and waveform widgets' chosen monitor) stay in step.
 */
const snapshots = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

function snapshot<T>(key: string, fallback: T): T {
  if (!snapshots.has(key)) snapshots.set(key, read(key, fallback));
  return snapshots.get(key) as T;
}

function store<T>(key: string, value: T) {
  snapshots.set(key, value);
  write(key, value);
  listeners.get(key)?.forEach((listener) => listener());
}

function subscribe(key: string, listener: () => void) {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

const noSubscription = () => () => {};

/**
 * Per-browser UI preference (a collapsed panel, a chosen camera), shared by
 * every component on the page that uses the same key. Never use it for
 * anything that must reach other people or survive a cleared browser.
 * Without a key it is plain component state.
 */
export function usePersistentState<T>(key: string | undefined, initial: T) {
  const [local, setLocal] = useState<T>(initial);
  const subscribeKey = useCallback(
    (listener: () => void) => subscribe(key!, listener),
    [key],
  );
  const shared = useSyncExternalStore(
    key ? subscribeKey : noSubscription,
    () => (key ? snapshot(key, initial) : undefined),
  );
  const value = key ? (shared as T) : local;

  const update = useCallback(
    (next: T | ((previous: T) => T)) => {
      if (!key) {
        setLocal(next);
        return;
      }
      const previous = snapshot(key, initial);
      const resolved =
        typeof next === "function"
          ? (next as (previous: T) => T)(previous)
          : next;
      store(key, resolved);
    },
    [key, initial],
  );
  return [value, update] as const;
}
