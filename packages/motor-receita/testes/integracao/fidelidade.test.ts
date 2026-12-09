import { describe, expect, it } from "vitest";
import { lerJson } from "../../src/index.ts";
import { chamarDireto, normalizar } from "../ferramentas/golden.ts";
import { executarCaso } from "../ferramentas/executar.ts";
import { casos, motor, oficiaisDir, urls } from "./apoio.ts";

const CALCULOS = ["/observabilidade/", "/base-calculo/"];

describe("fidelidade: o adaptador devolve o que o motor respondeu", () => {
  it("o corpus tem as 3 origens (oficiais, prova e Simples)", () => {
    const grupos = new Set(casos.map((c) => c.grupo));
    expect(grupos.has("prova")).toBe(true);
    expect(grupos.has("simples")).toBe(true);
    // Sem ENTRADAS_OFICIAIS_DIR a fidelidade dos oficiais não é conferida: melhor falhar que passar em silêncio.
    expect(oficiaisDir, "defina ENTRADAS_OFICIAIS_DIR").toBeTruthy();
    expect(grupos.has("oficiais")).toBe(true);
  });

  it("bruto igual à chamada direta, campo a campo, em todos os casos de cálculo e de base", async () => {
    const divergencias: string[] = [];
    let comparados = 0;
    for (const caso of casos) {
      const direto = await chamarDireto(urls, caso);
      const r = await executarCaso(motor, caso);
      const ehCalculo = CALCULOS.some((p) => caso.rota.startsWith(p));
      if (direto.status === 200 && ehCalculo) {
        if (!r.ok) {
          // Entrada recusada antes do envio (valor que não é decimal) só vale para os oficiais feitos para errar.
          if (r.erro.tipo === "ENTRADA_INVALIDA" && caso.grupo === "oficiais") continue;
          divergencias.push(`${caso.id}: motor 200, adaptador ${JSON.stringify(r.erro)}`);
          continue;
        }
        const bruto = (r.dados as { bruto: unknown }).bruto;
        comparados++;
        try {
          // A ordem dos erros de validação do motor varia entre chamadas; normalizar ordena.
          expect(normalizar(bruto)).toEqual(normalizar(lerJson(direto.texto)));
        } catch {
          divergencias.push(`${caso.id}: bruto diferente da chamada direta`);
        }
      } else if (direto.status === 422 && ehCalculo) {
        if (r.ok || r.erro.tipo !== "NEGOCIO")
          divergencias.push(`${caso.id}: 422 não virou NEGOCIO`);
      } else if (direto.status === 400) {
        if (r.ok || r.erro.tipo !== "ENTRADA_INVALIDA") {
          divergencias.push(`${caso.id}: 400 não virou ENTRADA_INVALIDA (${JSON.stringify(r)})`);
        }
      } else if (direto.status === 200 && !r.ok) {
        divergencias.push(`${caso.id}: motor 200, adaptador ${JSON.stringify(r.erro)}`);
      }
    }
    expect(divergencias).toEqual([]);
    expect(comparados).toBeGreaterThanOrEqual(100);
  });

  it("nenhum valor monetário passou por number: o bruto tem texto onde o motor mandou número", async () => {
    const caso = casos.find((c) => c.rota === "/base-calculo/base-calculo-unificada");
    if (!caso) throw new Error("sem caso de base");
    const r = await executarCaso(motor, caso);
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    const bruto = (r.dados as { bruto: { baseRG: unknown } }).bruto;
    expect(typeof bruto.baseRG).toBe("string");
  });
});
