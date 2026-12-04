import * as React from "react";

/**
 * ESM stand-in for `use-sync-external-store/shim`. React 19 ships the hook,
 * and reading it from the federation-shared module keeps a single React.
 */
export function useSyncExternalStore<Snapshot>(
  subscribe: (onStoreChange: () => void) => () => void,
  getSnapshot: () => Snapshot,
  getServerSnapshot?: () => Snapshot,
): Snapshot {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export default { useSyncExternalStore };
