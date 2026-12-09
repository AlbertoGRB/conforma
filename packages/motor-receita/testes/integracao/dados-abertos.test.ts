import { describe, expect, it } from "vitest";
import { criarLeitorDeDadosAbertos } from "../../src/index.ts";
import { config } from "./apoio.ts";

describe("dados abertos do motor de verdade", () => {
  it(
    "lê as tabelas inteiras, com o percentual que o motor manda com ponto (60.0)",
    { timeout: 120_000 },
    async () => {
      const r = await criarLeitorDeDadosAbertos(config).tabelas("2026-12-03");
      if (!r.ok) throw new Error(JSON.stringify(r.erro));
      expect(r.dados.classificacoes.length).toBeGreaterThan(100);
      expect(r.dados.ncms.length).toBeGreaterThan(1000);
      expect(r.dados.nbs.length).toBeGreaterThan(100);
      const reducoes = new Set(r.dados.classificacoes.map((c) => c.percentualReducaoCbs));
      expect(reducoes.has(60)).toBe(true);
      for (const c of r.dados.classificacoes) expect(typeof c.percentualReducaoCbs).toBe("number");
    },
  );
});
