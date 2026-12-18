import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The two sides of a class stay apart: what both need goes in classes/shared (its README says why).
  ...[
    ["mentor", "student"],
    ["student", "mentor"],
  ].map(([side, other]) => ({
    files: [`src/features/classes/${side}/**`],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: [`**/${other}/**`], message: "Move it to classes/shared." }] },
      ],
    },
  })),
  {
    files: ["src/features/classes/shared/**"],
    ignores: ["**/tests/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [{ group: ["**/mentor/**", "**/student/**"], message: "Shared serves both." }],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
