import { describe, expect, it } from "vitest";
import { conferirApelido, textoDasNotasDoMes } from "./entrada";

describe("textoDasNotasDoMes", () => {
  it("trata zero, uma e várias notas", () => {
    expect(textoDasNotasDoMes(0)).toBe("Nenhuma nota chegou por e-mail neste mês.");
    expect(textoDasNotasDoMes(1)).toBe("1 nota chegou por e-mail neste mês.");
    expect(textoDasNotasDoMes(1214)).toBe("1.214 notas chegaram por e-mail neste mês.");
  });
});

describe("conferirApelido", () => {
  it("aceita em branco e apelido bem formado", () => {
    expect(conferirApelido("  ")).toEqual({ ok: true, base: undefined });
    expect(conferirApelido(" Aurora-Notas ")).toEqual({ ok: true, base: "aurora-notas" });
  });

  it("recusa curto, com espaço, acento ou começando por hífen", () => {
    for (const ruim of ["ab", "aurora notas", "contábil", "-aurora"]) {
      expect(conferirApelido(ruim).ok).toBe(false);
    }
  });
});
