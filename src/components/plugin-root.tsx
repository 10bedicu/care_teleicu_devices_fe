import type { ReactNode } from "react";

import { registerTranslations } from "@/lib/i18n";

import "@/styles/index.css";

registerTranslations();

/**
 * Every surface the plugin renders inside CARE starts here. The `teleicu`
 * class is the scope the build gives all plugin utilities, so nothing styled
 * by the plugin can leak onto host elements.
 */
export function PluginRoot({ children }: { children: ReactNode }) {
  return <div className="teleicu">{children}</div>;
}
