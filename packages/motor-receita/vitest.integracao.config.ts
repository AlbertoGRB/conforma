import { defineConfig } from "vitest/config";

// Suíte contra os motores de verdade. Fica fora do `pnpm test` padrão (a raiz exclui
// "integracao"). Precisa de MOTOR_REGIME_URL e MOTOR_SIMPLES_URL; ENTRADAS_OFICIAIS_DIR
// aponta para src/test/resources/entradas do código da Receita no commit fixado.
export default defineConfig({
  test: {
    name: "motor-receita-integracao",
    include: ["testes/integracao/**/*.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 60_000,
    setupFiles: ["testes/integracao/ambiente.ts"],
  },
});
