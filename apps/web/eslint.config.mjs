import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  // Telas da carteira (spec 005): nada de console, de banco no navegador nem de HTML cru.
  {
    files: [
      "features/analise/**",
      "features/painel/**",
      "features/pendencias/**",
      "features/busca/**",
      "features/clientes/**",
      "shared/ui/dialogo.tsx",
      "shared/ui/barras-por-mes.tsx",
      "shared/ui/selo-de-severidade.tsx",
      "shared/ui/caixa-de-busca.tsx",
    ],
    ignores: ["**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-console": "error",
      "react/no-danger": "error",
      "no-restricted-imports": [
        "error",
        {
          patterns: [{ group: ["@supabase/*"], message: "A tela só fala com /api/v1." }],
        },
      ],
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Gerados por deploy/danfse (wasm_exec.js do Go): não são código nosso.
    "public/danfse/**",
  ]),
]);

export default eslintConfig;
