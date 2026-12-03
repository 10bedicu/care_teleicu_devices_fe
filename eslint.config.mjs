import eslint from "@eslint/js";
import prettier from "eslint-config-prettier";
import i18next from "eslint-plugin-i18next";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "public"] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,mts,mjs}"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.browser, ...globals.node },
    },
    settings: { react: { version: "detect" } },
    linterOptions: { reportUnusedDisableDirectives: true },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "i18next",
              message:
                "i18next is not shared with the host. Use useTranslation from @/lib/i18n.",
            },
            {
              name: "raviger",
              message: "CARE 3.1 uses @tanstack/react-router.",
            },
          ],
          patterns: [
            {
              group: ["../*"],
              message: "Use the @/ alias instead of parent-relative imports.",
            },
          ],
        },
      ],
    },
  },
  {
    // Hooks live in .ts files too, so check both.
    files: ["**/*.{ts,tsx}"],
    plugins: { react, "react-hooks": reactHooks, i18next },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs["jsx-runtime"].rules,
      ...reactHooks.configs.recommended.rules,
      "react/prop-types": "off",
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-only",
          "jsx-attributes": {
            include: ["aria-label", "title", "placeholder", "alt", "label"],
          },
          callees: { exclude: [".*"] },
        },
      ],
    },
  },
  {
    // The playground is a dev harness that plays host (it owns i18next).
    files: ["playground/**"],
    rules: {
      "i18next/no-literal-string": "off",
      "no-restricted-imports": "off",
    },
  },
  {
    // Node scripts sit outside src and have no @/ alias.
    files: ["scripts/**"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // Vendored CareUI primitives: kept byte-for-byte with care_fe.
    files: ["src/components/ui/**", "src/hooks/use-auto-space.ts"],
    linterOptions: { reportUnusedDisableDirectives: false },
    rules: {
      "i18next/no-literal-string": "off",
      "react-hooks/exhaustive-deps": "off",
    },
  },
  prettier,
);
