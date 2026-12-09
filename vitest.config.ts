import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const projeto = (nome: string, raiz: string) => ({
  test: {
    name: nome,
    root: raiz,
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["**/node_modules/**", "**/fixtures/**"],
  },
});

// O projeto web resolve "@/..." como o tsconfig e prepara o jsdom só nos testes que pedem o ambiente.
const projetoWeb = {
  resolve: { alias: { "@": fileURLToPath(new URL("./apps/web", import.meta.url)) } },
  test: {
    ...projeto("web", "apps/web").test,
    setupFiles: ["./shared/testes/preparar.ts"],
  },
};

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      projeto("guardas", "scripts/guardas"),
      projeto("worker", "apps/worker"),
      projetoWeb,
      {
        test: {
          name: "pacotes",
          root: "packages",
          include: ["*/src/**/*.test.ts", "*/testes/**/*.test.ts"],
          exclude: ["**/node_modules/**", "**/fixtures/**", "**/integracao/**"],
        },
      },
    ],
  },
});
