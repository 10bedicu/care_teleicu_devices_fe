import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import i18n from "i18next";
import { StrictMode, createContext } from "react";
import { createRoot } from "react-dom/client";
import { initReactI18next } from "react-i18next";
import { Toaster } from "sonner";

import "./host.css";
import { Playground } from "./playground";

// Point the plugin's API client at the mock server (npm run mock).
window.CARE_API_URL =
  import.meta.env.REACT_CARE_API_URL ?? "https://teleicu-mock.localhost";

// CARE owns i18next in production; the playground plays host here.
await i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  resources: {},
  interpolation: { escapeValue: false },
});

// CARE exposes its auth context on window; plugins read the user from it.
const AuthUserContext = createContext<{
  user?: { username?: string } | null;
} | null>(null);
window.AuthUserContext = AuthUserContext;
const auth = { user: { username: "dr.meera" } };

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const router = createRouter({
  routeTree: createRootRoute({ component: Playground }),
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthUserContext.Provider value={auth}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster richColors position="bottom-right" />
      </QueryClientProvider>
    </AuthUserContext.Provider>
  </StrictMode>,
);
