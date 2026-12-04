import { type ComponentType, type ReactNode, Suspense, lazy } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { PluginRoot } from "@/components/plugin-root";

/**
 * Device forms and cards load on demand, inside their own Suspense so CARE's
 * page never suspends as a whole while the chunk arrives.
 */
export function lazyDeviceComponent<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
  fallback: ReactNode = <Skeleton className="h-40 w-full rounded-lg" />,
) {
  const Inner = lazy(load);
  function DeviceComponent(props: P) {
    return (
      <Suspense fallback={<PluginRoot>{fallback}</PluginRoot>}>
        <Inner {...props} />
      </Suspense>
    );
  }
  return DeviceComponent;
}
