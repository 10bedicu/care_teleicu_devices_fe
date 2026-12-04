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
  /**
   * Name in the workspace editor's section picker, layout preview and
   * settings sheet (care_fe 3.1 with ohcnetwork/care_fe#17547). Plain
   * English without `:`, which CARE's `t()` reads as a namespace separator.
   * Older hosts ignore it and show the widget type.
   */
  title?: string;
  /** One-line summary under the title in the editor. Same rules. */
  description?: string;
}

/** CARE's `DeviceDetail`, the parts the device page cards use. */
export interface DeviceDetailRead {
  id: string;
  registered_name: string;
  user_friendly_name?: string;
  care_type?: string;
  care_metadata: Record<string, unknown>;
  current_location?: LocationRef | null;
  current_encounter?: { id: string } | null;
}

/** Props of a device type's form section on CARE's add/edit device page. */
export interface DeviceConfigureFormProps {
  facilityId: string;
  /** The device's `care_metadata` when editing (as read), or what the form
   *  last emitted. */
  metadata: Record<string, unknown>;
  /** Replaces the metadata CARE submits; its keys become request fields. */
  onChange: (metadata: Record<string, unknown>) => void;
}

/** Props of a device type's card on CARE's device page. */
export interface DeviceShowCardProps {
  device: DeviceDetailRead;
  facilityId: string;
}

export interface DeviceManifest {
  /** The device's `care_type`. */
  type: string;
  icon?: ComponentType<{ className?: string }>;
  configureForm?: ComponentType<DeviceConfigureFormProps>;
  showPageCard?: ComponentType<DeviceShowCardProps>;
}

export interface PluginManifest {
  plugin: string;
  routes?: Record<string, never>;
  encounterWidgets?: Record<string, EncounterWidgetDefinition>;
  devices?: readonly DeviceManifest[];
}
