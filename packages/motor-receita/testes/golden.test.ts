import { describe, expect, it } from "vitest";
import type { Calculo, NomeMotor, Resposta } from "@conforma/dominio/motor";
import { criarMotorReceita, lerJson } from "../src/index.ts";
import { CONFIG, dependenciasDeTeste, fetchSimulado, resposta } from "./apoio.ts";
import { executarCaso } from "./ferramentas/executar.ts";
import { lerGolden, listarGolden, versoesGolden, type Golden } from "./ferramentas/golden.ts";

// O fetch simulado devolve a resposta gravada de cada caso; o adaptador roda sem rede.
// A entrada não importa aqui (o motor simulado a ignora), só a leitura da resposta.
const ENTRADA_VAZIA: Record<string, unknown> = {
  "/observabilidade/regime-geral": { itens: [] },
  "/observabilidade/simples-nacional": { itens: [] },
  "/base-calculo/base-calculo-unificada": { anoFatoGerador: 2026 },
  "/base-calculo/base-calculo-unificada-nfse": { anoFatoGerador: 2026 },
  "/xml/validate": "<a/>",
  "/nfse/indicador-operacao/validate": { cIndOp: "1", cClassTrib: "1", nbs: "1", data: "x" },
};

function replay(g: Golden) {
  const corpo = JSON.stringify(g.resposta);
  const sim = fetchSimulado(() => resposta(g.status, corpo, "application/json"));
  const { deps } = dependenciasDeTeste(sim.fetch);
  const motor = criarMotorReceita(CONFIG, deps);
  const caminho = new URL(g.rota, "http://motor").pathname;
  return executarCaso(motor, { rota: g.rota, corpo: ENTRADA_VAZIA[caminho] ?? null });
}

function dinheiro(valor: unknown, ...caminho: string[]): string {
  let atual = valor as Record<string, unknown> | undefined;
  for (const c of caminho) atual = atual?.[c] as Record<string, unknown> | undefined;
  return typeof atual === "string" ? atual : "0.00";
}

function dinheiroOuNulo(valor: unknown, campo: string): string | null {
  const atual = (valor as Record<string, unknown> | undefined)?.[campo];
  return typeof atual === "string" ? atual : null;
}

// Soma independente do adaptador: tira o ponto e soma como inteiro na escala maior.
function somaIndependente(a: string, b: string): string {
  const casas = Math.max(a.split(".")[1]?.length ?? 0, b.split(".")[1]?.length ?? 0);
  const inteiro = (x: string) => {
    const [i = "", f = ""] = x.split(".");
    return BigInt(i + f.padEnd(casas, "0"));
  };
  const texto = (inteiro(a) + inteiro(b)).toString().padStart(casas + 1, "0");
  return casas === 0 ? texto : `${texto.slice(0, -casas)}.${texto.slice(-casas)}`;
}

function conferirIbsDoItem(g: Golden, c: Calculo, objetos: { nObj: number }[]) {
  c.itens.forEach((item, i) => {
    const o = objetos[i] as unknown as {
      tribCalc?: Record<string, unknown> & {
        IBSCBS?: { gIBSCBS?: Record<string, Record<string, string>> };
      };
    };
    const rotulo = `${g.caso} item ${item.numero}`;
    if (g.motor === "simples-nacional") {
      const t = o.tribCalc as { pIBSSN?: string; vIBSSN?: string } | undefined;
      expect(item.ibsUf, rotulo).toBeUndefined();
      expect(item.ibsMun, rotulo).toBeUndefined();
      if (t?.vIBSSN === undefined) {
        expect(item.ibs, rotulo).toBeUndefined();
      } else {
        expect(item.ibs, rotulo).toEqual({
          aliquota: t.pIBSSN,
          aliquotaEfetiva: t.pIBSSN,
          valor: t.vIBSSN,
        });
      }
      return;
    }
    const uf = item.ibsUf;
    const mun = item.ibsMun;
    if (!uf || !mun) {
      expect(item.ibs, rotulo).toBeUndefined();
      return;
    }
    expect(item.ibs, rotulo).toEqual({
      aliquota: somaIndependente(uf.aliquota, mun.aliquota),
      aliquotaEfetiva: somaIndependente(uf.aliquotaEfetiva, mun.aliquotaEfetiva),
      valor: somaIndependente(uf.valor, mun.valor),
    });
    const bruto = o.tribCalc?.IBSCBS?.gIBSCBS;
    expect(item.ibs?.valor, rotulo).toBe(
      somaIndependente(bruto?.gIBSUF?.vIBSUF ?? "0", bruto?.gIBSMun?.vIBSMun ?? "0"),
    );
  });
}

function conferirCalculo(g: Golden, r: Resposta<unknown>) {
  if (!r.ok) throw new Error(`${g.caso}: ${JSON.stringify(r.erro)}`);
  const c = r.dados as Calculo;
  const bruto = lerJson(JSON.stringify(g.resposta)) as {
    objetos: { nObj: number; erros?: unknown[]; motivoEstado?: unknown }[];
    total?: unknown;
  };
  expect(c.bruto, g.caso).toEqual(bruto);
  expect(c.itens.map((i) => i.numero)).toEqual(bruto.objetos.map((o) => o.nObj));
  c.itens.forEach((item, i) => {
    const o = bruto.objetos[i];
    const esperados = (o?.erros?.length ?? 0) + (o?.motivoEstado ? 1 : 0);
    expect(item.erros, `${g.caso} item ${item.numero}`).toHaveLength(esperados);
  });
  conferirIbsDoItem(g, c, bruto.objetos);
  const total = bruto.total as Record<string, unknown> | undefined;
  if (g.motor === "regime-regular") {
    const t = ["tribCalc", "IBSCBSTot"] as const;
    expect(c.totais.cbs).toBe(dinheiro(total, t[0], t[1], "gCBS", "vCBS"));
    expect(c.totais.ibs).toBe(dinheiro(total, t[0], t[1], "gIBS", "vIBS"));
    expect(c.totais.baseCalculo).toBe(dinheiro(total, t[0], t[1], "vBCIBSCBS"));
    expect(c.totais.impostoSeletivo).toBe(dinheiro(total, t[0], "ISTot", "vIS"));
  } else {
    // No Simples, total que o motor não devolveu é "não se aplica" (null), nunca "0.00".
    expect(c.totais.baseCalculo).toBe(dinheiroOuNulo(total, "vBC"));
    expect(c.totais.cbs).toBe(dinheiroOuNulo(total, "vCBSSNtot"));
    expect(c.totais.ibs).toBe(dinheiroOuNulo(total, "vIBSSNtot"));
    expect(c.totais.impostoSeletivo).toBe(dinheiroOuNulo(total, "totalIs"));
  }
}

const motores: NomeMotor[] = ["regime-regular", "simples-nacional"];

for (const motor of motores) {
  for (const versao of versoesGolden(motor)) {
    describe(`golden ${motor} ${versao}, lido offline`, () => {
      const arquivos = listarGolden(motor, versao);

      it("tem casos gravados", () => {
        expect(arquivos.length).toBeGreaterThan(0);
      });

      it("o adaptador lê cada resposta gravada sem perder nem inventar nada", async () => {
        for (const arquivo of arquivos) {
          const g = lerGolden(arquivo);
          const r = await replay(g);
          const caminho = new URL(g.rota, "http://motor").pathname;
          const ehCalculo = caminho.startsWith("/observabilidade/");
          if (g.status === 200 && ehCalculo) {
            conferirCalculo(g, r);
          } else if (g.status === 200) {
            expect(r.ok, `${g.caso}: ${JSON.stringify(r)}`).toBe(true);
          } else if (caminho === "/xml/validate" && g.status === 422) {
            expect(r.ok && (r.dados as { valido: boolean }).valido, g.caso).toBe(false);
          } else if (g.status === 422) {
            expect(r.ok, g.caso).toBe(false);
            if (!r.ok) expect(r.erro.tipo).toBe("NEGOCIO");
          } else if (g.status === 400) {
            expect(r.ok === false && r.erro.tipo, g.caso).toBe("ENTRADA_INVALIDA");
          } else if (g.status === 404) {
            const consulta = g.metodo === "GET" && caminho.startsWith("/nfse/");
            expect(r.ok === false && r.erro.codigo, g.caso).toBe(
              consulta ? "NAO_ENCONTRADO" : "RESPOSTA_FORA_DO_CONTRATO",
            );
          }
        }
      });

      it("o 422 do motor traz todos os erros em erros, na mesma ordem", async () => {
        for (const arquivo of arquivos) {
          const g = lerGolden(arquivo);
          const caminho = new URL(g.rota, "http://motor").pathname;
          if (g.status !== 422 || caminho === "/xml/validate") continue;
          const r = await replay(g);
          const corpo = lerJson(JSON.stringify(g.resposta)) as { errors?: { code?: string }[] };
          if (r.ok) continue;
          expect(r.erros[0], g.caso).toEqual(r.erro);
          expect(r.erros.length, g.caso).toBe(Math.max(corpo.errors?.length ?? 0, 1));
          expect(r.erro.mensagem, g.caso).not.toMatch(/\(mais \d+/);
        }
      });

      it("o 422 do motor chega com o código do primeiro erro", async () => {
        for (const arquivo of arquivos) {
          const g = lerGolden(arquivo);
          const caminho = new URL(g.rota, "http://motor").pathname;
          if (g.status !== 422 || caminho === "/xml/validate") continue;
          const r = await replay(g);
          const corpo = lerJson(JSON.stringify(g.resposta)) as { errors?: { code?: string }[] };
          if (!r.ok && corpo.errors?.[0]?.code) expect(r.erro.codigo).toBe(corpo.errors[0].code);
        }
      });
    });
  }
}

describe("golden do Simples contra o resultado esperado do corpus", () => {
  it("cada operação do corpus deu o estado e o código previstos", async () => {
    const { carregarCorpus } = await import("./ferramentas/corpus.ts");
    const { caminhoGolden } = await import("./ferramentas/golden.ts");
    const { existsSync } = await import("node:fs");
    const casos = carregarCorpus().filter((c) => c.grupo === "simples");
    for (const caso of casos) {
      const versao = versoesGolden("simples-nacional")[0];
      if (!versao) throw new Error("sem golden do Simples");
      const arquivo = caminhoGolden("simples-nacional", versao, caso.id);
      expect(existsSync(arquivo), caso.id).toBe(true);
      const g = lerGolden(arquivo);
      expect(g.status, caso.id).toBe(caso.esperado?.status);
      const r = await replay(g);
      if (g.status === 422) {
        expect(r.ok === false && r.erro.codigo, caso.id).toBe(caso.esperado?.codigo);
      } else if (r.ok) {
        const c = r.dados as Calculo;
        expect(c.itens[0]?.estado, caso.id).toBe(caso.esperado?.estado);
        if (caso.esperado?.codigo)
          expect(c.itens[0]?.erros[0]?.codigo, caso.id).toBe(caso.esperado.codigo);
      } else {
        throw new Error(`${caso.id}: ${JSON.stringify(r.erro)}`);
      }
    }
  });
});
