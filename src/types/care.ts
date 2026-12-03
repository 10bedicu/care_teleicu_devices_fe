/**
 * The slices of CARE's types this plugin relies on. Mirrors care_fe 3.1
 * (`src/pluginTypes.ts`, `src/types/...`); keep fields optional unless the
 * plugin cannot work without them.
 */
import type { ComponentType, LazyExoticComponent } from "react";

export interface LocationRef {
  id: string;
  name: string;
}

export interface FacilityRef {
  id: string;
  name: string;
}

export type EncounterStatus =
  | "planned"
  | "in_progress"
  | "on_hold"
  | "discharged"
  | "completed"
  | "cancelled"
  | "discontinued"
  | "entered_in_error"
  | "unknown";

export interface EncounterRead {
  id: string;
  status: EncounterStatus;
  facility: FacilityRef;
  current_location: LocationRef | null;
}

/** Props CARE passes to every workspace widget (`PluginEncounterWidgetProps`). */
export interface EncounterWidgetProps {
  patientId: string;
  encounterId: string;
  encounter: EncounterRead;
  facilityId?: string;
  /** The workspace author's title, if they set one. */
  title?: string;
  /** Unvalidated workspace config. Widgets parse it themselves. */
  config: Record<string, unknown>;
  /** True when the viewer cannot write clinical data for this encounter. */
  readOnly: boolean;
}

/** JSON Schema 2020-12 object, as the workspace config editor reads it. */
export type JsonSchema = Record<string, unknown>;

export interface EncounterWidgetDefinition {
  component:
    | ComponentType<EncounterWidgetProps>
    | LazyExoticComponent<ComponentType<EncounterWidgetProps>>;
  configSchema: JsonSchema;
  requiresActiveEncounter?: boolean;
}

export interface DeviceManifest {
  /** The device's `care_type`. */
  type: string;
  icon?: ComponentType<{ className?: string }>;
}

export interface PluginManifest {
  plugin: string;
  routes?: Record<string, never>;
  encounterWidgets?: Record<string, EncounterWidgetDefinition>;
  devices?: readonly DeviceManifest[];
}
