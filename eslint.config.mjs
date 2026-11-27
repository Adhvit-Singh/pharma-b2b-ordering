import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Separate projects with their own tooling: the Expo app and Node/Python
    // data-import scripts (CommonJS).
    "mobile/**",
    "scripts/**",
  ]),
  {
    // Existing code still has ~60 `any` types; keep them visible as warnings
    // and type new code properly instead of blocking CI.
    rules: { "@typescript-eslint/no-explicit-any": "warn" },
  },
]);

export default eslintConfig;
