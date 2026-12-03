import {
  getI18n,
  useTranslation as useI18nextTranslation,
} from "react-i18next";

import en from "@locale/en.json";

/**
 * The plugin's own i18next namespace. Translations ship inside the bundle and
 * are added to CARE's i18next instance (shared through react-i18next), so
 * they load even when the plug config has no usable `meta.url`.
 */
export const NAMESPACE = "teleicu";

const bundles: Record<string, Record<string, string>> = { en };

let registered = false;

export function registerTranslations() {
  if (registered) return;
  const i18n = getI18n();
  if (!i18n) return;
  for (const [language, resources] of Object.entries(bundles)) {
    i18n.addResourceBundle(language, NAMESPACE, resources, true, false);
  }
  registered = true;
}

export type TranslationKey = keyof typeof en;

export function useTranslation() {
  registerTranslations();
  return useI18nextTranslation(NAMESPACE);
}
