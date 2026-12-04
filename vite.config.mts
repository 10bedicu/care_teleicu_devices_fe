import federation from "@originjs/vite-plugin-federation";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

import { scopeCss } from "./scripts/vite-scope-css";

const shim = (file: string) => path.resolve(__dirname, "src/shims", file);

/**
 * Two outputs from one config:
 *
 * - `vite build` produces the federated remote (`dist/assets/remoteEntry.js`)
 *   that CARE loads. Only `./manifest` is exposed.
 * - `vite` (dev) serves the playground in `index.html`, which mounts the
 *   widgets outside CARE against the mock server (`npm run mock`).
 */
export default defineConfig(({ command }) => ({
  envPrefix: "REACT_",
  plugins: [
    federation({
      name: "care_teleicu_devices",
      filename: "remoteEntry.js",
      exposes: {
        "./manifest": "./src/manifest.ts",
      },
      // Keep in step with care_fe's `shared` list (vite.config.mts). These
      // resolve to the host's single instance at runtime.
      shared: [
        "react",
        "react-dom",
        "react-i18next",
        "@tanstack/react-query",
        "@tanstack/react-router",
        "sonner",
      ],
    }),
    tailwindcss(),
    react(),
    // The host already ships Tailwind's preflight and the same utilities.
    // Scope ours to `.teleicu` so they can never restyle host elements.
    ...(command === "build" ? [scopeCss(".teleicu")] : []),
  ],
  build: {
    target: "es2022",
    minify: true,
    sourcemap: true,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      output: { format: "esm" },
      input: { main: "./src/index.ts" },
    },
  },
  // Under portless (`portless`, `npm run playground`) the port comes from
  // PORT and the server is reached at https://<name>.localhost.
  server: {
    port: Number(process.env.PORT) || 10120,
    strictPort: true,
  },
  // Pre-bundle up front so the playground never loads two React copies
  // while Vite re-optimises newly discovered dependencies.
  optimizeDeps: {
    include: [
      "react",
      "react/jsx-runtime",
      "react-dom/client",
      "react-i18next",
      "i18next",
      "@tanstack/react-query",
      "@tanstack/react-router",
      "@base-ui/react/button",
      "@base-ui/react/merge-props",
      "@base-ui/react/use-render",
      "class-variance-authority",
      "clsx",
      "lucide-react",
      "tailwind-merge",
      "zod",
    ],
  },
  preview: {
    port: Number(process.env.PORT) || 10120,
    strictPort: true,
    allowedHosts: true,
    host: process.env.HOST ?? "0.0.0.0",
    cors: { origin: "*" },
  },
  resolve: {
    alias: {
      // Base UI imports the CommonJS `use-sync-external-store` shims, which
      // would `require("react")` and bundle a second React. These ESM
      // versions call the federation-shared React instead.
      "use-sync-external-store/shim/with-selector.js": shim("with-selector.ts"),
      "use-sync-external-store/shim/with-selector": shim("with-selector.ts"),
      "use-sync-external-store/shim/index.js": shim("shim.ts"),
      "use-sync-external-store/shim": shim("shim.ts"),
      "@locale": path.resolve(__dirname, "public/locale"),
      "@": path.resolve(__dirname, "src"),
    },
  },
}));
