// The one ESLint setting for every Nerd Apply repo (nerdapply-pipeline DECISIONS TM26). Managed by
// nerdapply-shared repo-kit: never edit it in a repo. A repo adds its own ignores or rules in
// eslint.local.mjs (an array of config objects), which this file loads when it exists.
// Rules are syntactic only (no type-aware linting) so lint stays fast; tsc is the type gate.
import { existsSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

const local = existsSync(new URL("./eslint.local.mjs", import.meta.url))
  ? (await import("./eslint.local.mjs")).default
  : [];

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/coverage/**",
      "**/migrations/**",
      "**/next-env.d.ts",
      "**/out/**",
      "**/generated/**",
      "**/*.generated.ts",
      "apps/*/design/**",
      ".nerdapply-shared/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...globals.node },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      // No loose types (AdmissionsOS's no-any guard). Say what a value is, or use unknown and check it.
      "@typescript-eslint/no-explicit-any": "error",
      // The log door (packages/kernel/src/log.ts) is enforced by nd-guard, not here.
      "no-console": "off",
    },
  },
  ...local,
);
