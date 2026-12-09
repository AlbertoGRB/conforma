import { describe, expect, it } from "vitest";
import { dataEHora, duracaoDoLote, loteEncerrado } from "./lote";

describe("duracaoDoLote", () => {
  const criadoEm = "2026-11-24T12:00:00.000Z";

  it("escreve segundos, minutos e minutos com segundos", () => {
    expect(duracaoDoLote({ criadoEm, concluidoEm: "2026-11-24T12:00:45.000Z" })).toBe("45 s");
    expect(duracaoDoLote({ criadoEm, concluidoEm: "2026-11-24T12:02:40.000Z" })).toBe("2 min 40 s");
    expect(duracaoDoLote({ criadoEm, concluidoEm: "2026-11-24T12:03:00.000Z" })).toBe("3 min");
  });

  it("não inventa duração para lote que ainda não terminou", () => {
    expect(duracaoDoLote({ criadoEm, concluidoEm: null })).toBeNull();
  });
});

describe("loteEncerrado", () => {
  it("só concluído e falhou encerram", () => {
    expect(loteEncerrado("concluido")).toBe(true);
    expect(loteEncerrado("falhou")).toBe(true);
    expect(loteEncerrado("lendo")).toBe(false);
    expect(loteEncerrado("aguardando_envio")).toBe(false);
  });
});

describe("dataEHora", () => {
  it("usa o fuso de São Paulo", () => {
    expect(dataEHora("2026-11-24T13:30:00.000Z")).toBe("24/11/2026 10:30");
  });
});
