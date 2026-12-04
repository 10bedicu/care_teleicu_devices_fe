/**
 * What CARE puts on `window` for plugins (care_fe/src/index.tsx). Everything
 * the plugin reads from the host page goes through here.
 */
declare global {
  interface Window {
    CARE_API_URL?: string;
  }
}

/** Matches care_fe's `LocalStorageKeys.accessToken`. */
const ACCESS_TOKEN_KEY = "care_access_token";

export function careApiUrl(): string {
  return window.CARE_API_URL ?? window.location.origin;
}

export function accessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}
