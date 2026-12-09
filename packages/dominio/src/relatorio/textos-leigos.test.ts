import { describe, expect, it } from "vitest";
import { CODIGOS_DE_PENDENCIA } from "../analise/index.ts";
import { TEXTOS_LEIGOS } from "./textos-leigos.ts";

describe("textos leigos", () => {
  it("cobrem os 12 códigos da 004, sem sobra", () => {
    expect(Object.keys(TEXTOS_LEIGOS).sort()).toEqual([...CODIGOS_DE_PENDENCIA].sort());
    expect(CODIGOS_DE_PENDENCIA).toHaveLength(12);
  });

  it("não levam algarismo nem código técnico", () => {
    for (const [codigo, t] of Object.entries(TEXTOS_LEIGOS)) {
      const texto = `${t.titulo} ${t.comoCorrigir}`;
      expect(texto, codigo).not.toMatch(/\d/);
      expect(texto, codigo).not.toContain(codigo);
      expect(texto, codigo).not.toMatch(/[a-z]+_[a-z_]+/);
      expect(t.titulo.length).toBeGreaterThan(0);
      expect(t.comoCorrigir.length).toBeGreaterThan(0);
    }
  });
});
