import { type Context, createContext, useContext } from "react";

interface AuthContextValue {
  user?: { username?: string } | null;
}

declare global {
  interface Window {
    /** CARE's auth context object (care_fe/src/index.tsx). */
    AuthUserContext?: Context<AuthContextValue | null>;
  }
}

const Missing = createContext<AuthContextValue | null>(null);

/**
 * The signed-in user's username, read from CARE's auth context through the
 * shared React instance. Null outside CARE.
 */
export function useUsername(): string | null {
  const context = useContext(window.AuthUserContext ?? Missing);
  return context?.user?.username ?? null;
}
