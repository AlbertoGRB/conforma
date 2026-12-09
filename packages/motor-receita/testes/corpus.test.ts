import { describe, expect, it } from "vitest";
import { carregarCorpus } from "./ferramentas/corpus.ts";
import { schemaDaRota } from "./ferramentas/schemas-entrada.ts";

const oficiaisDir = process.env.ENTRADAS_OFICIAIS_DIR;

describe("corpus da prova (21 notas sintéticas)", () => {
  const casos = carregarCorpus().filter((c) => c.grupo === "prova");

  it("tem as 21 notas e as 89 chamadas capturadas", () => {
    const notas = new Set(casos.map((c) => c.id.split("__")[1]));
    expect(notas.size).toBe(21);
    expect(casos).toHaveLength(89);
  });

  it("cada chamada passa no schema de entrada", () => {
    for (const caso of casos) {
      const schema = schemaDaRota(caso.rota);
      if (!schema) {
        expect(caso.metodo, caso.id).toBe("GET");
        continue;
      }
      const r = schema.safeParse(caso.corpo);
      expect(r.success, `${caso.id}: ${r.success ? "" : JSON.stringify(r.error.issues[0])}`).toBe(
        true,
      );
    }
  });

  it("não tem nada que pareça dado pessoal real: só documentos de exemplo", () => {
    const xml = casos.filter((c) => typeof c.corpo === "string").map((c) => c.corpo as string);
    for (const texto of xml) {
      expect(texto).not.toMatch(/<CPF>/);
    }
  });
});

describe("corpus do Simples (12 operações)", () => {
  const casos = carregarCorpus().filter((c) => c.grupo === "simples");

  it("tem 12 operações, cada uma com o resultado esperado declarado", () => {
    expect(casos).toHaveLength(12);
    for (const c of casos) expect(c.esperado?.status, c.id).toBeDefined();
  });

  it("cobre CALCULADO, cada motivo de NAO_CALCULADO, VSN-003, VSN-019 e VSN-047", () => {
    const codigos = casos.map((c) => c.esperado?.codigo);
    for (const codigo of [
      "CATIVSN_AUSENTE",
      "CATIVSN_DESCONHECIDO",
      "CATIVSN_INADMISSIVEL_NO_DOCUMENTO",
      "VSN-003",
      "VSN-019",
      "VSN-047",
    ]) {
      expect(codigos, codigo).toContain(codigo);
    }
    expect(casos.some((c) => c.esperado?.estado === "CALCULADO")).toBe(true);
  });

  it("cada operação passa no schema de entrada", () => {
    for (const caso of casos) {
      const r = schemaDaRota(caso.rota)?.safeParse(caso.corpo);
      expect(
        r?.success,
        `${caso.id}: ${r && !r.success ? JSON.stringify(r.error.issues[0]) : ""}`,
      ).toBe(true);
    }
  });
});

describe.skipIf(!oficiaisDir)("entradas oficiais da Receita (lidas do commit fixado)", () => {
  const casos = carregarCorpus(oficiaisDir).filter((c) => c.grupo === "oficiais");

  it("traz as entradas de cálculo, de base e os dois XML de modelo", () => {
    const porRota = (inicio: string) => casos.filter((c) => c.rota.startsWith(inicio)).length;
    expect(porRota("/observabilidade/regime-geral")).toBe(81);
    expect(porRota("/base-calculo/base-calculo-unificada-nfse")).toBe(1);
    expect(porRota("/base-calculo/base-calculo-unificada?")).toBe(0);
    expect(casos.filter((c) => c.rota === "/base-calculo/base-calculo-unificada")).toHaveLength(2);
    expect(porRota("/xml/validate")).toBe(2);
  });

  it("cada entrada passa no schema de entrada", () => {
    for (const caso of casos) {
      const r = schemaDaRota(caso.rota)?.safeParse(caso.corpo);
      expect(
        r?.success,
        `${caso.id}: ${r && !r.success ? JSON.stringify(r.error.issues[0]) : ""}`,
      ).toBe(true);
    }
  });
});
