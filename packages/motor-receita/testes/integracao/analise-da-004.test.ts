import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analisarNota } from "@conforma/dominio/analise";
import type { AnaliseFeita, EntradaDaAnalise } from "@conforma/dominio/analise";
import { lerNota } from "@conforma/dominio/nota";
import type { NotaLida } from "@conforma/dominio/nota";
import { motor } from "./apoio.ts";

/*
 * A análise da 004 (adaptador e domínio) contra os motores de verdade, sobre as 21 notas sintéticas
 * da prova. O mesmo gabarito roda no `pnpm test` com o motor simulado; aqui o motor é o real.
 */
const SINTETICAS = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "prova-motor",
  "amostras",
  "sinteticas",
);
const ler = (arquivo: string) => readFileSync(join(SINTETICAS, arquivo), "utf8");

function notaDe(xml: string): NotaLida {
  const l = lerNota(xml);
  if (l.tipo !== "nota") throw new Error("amostra ilegível");
  // As amostras são de homologação (tpAmb 2); a decisão 11 da 004 só analisa produção.
  return { ...l.nota, ambiente: "producao" };
}

const entrada = (nota: NotaLida, n = 1): EntradaDaAnalise => ({
  notaId: `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`,
  nota,
  simples: { cAtivSN: null, aliquotas: null },
  referencia: null,
  referencia2027: null,
});

async function analisar(nota: NotaLida, xml: string, n = 1): Promise<AnaliseFeita> {
  const r = await analisarNota(entrada(nota, n), { motor, xml: async () => xml });
  if ("adiada" in r) throw new Error(`adiada: ${r.motivo}`);
  return r;
}

const codigos = (r: AnaliseFeita) => [...new Set(r.pendencias.map((p) => p.codigo))].sort();

const ESPERADO: Record<string, string> = {
  cbs: "cbs_diferente",
  esfera: "ibs_esfera_errada",
  classificacao: "classificacao_incompativel",
  desconto: "desconto_fora_da_base",
  total: "total_nao_fecha",
  grupo: "grupo_ibscbs_ausente",
  centavo: "arredondamento_um_centavo",
  leiaute: "xml_fora_do_leiaute",
  local: "local_incidencia_diferente",
  indicador: "indicador_incompativel",
};

describe("as 21 notas da prova, com os motores de verdade", () => {
  const manifesto = JSON.parse(ler("manifesto.json")) as Record<string, string | null>;

  it("o gabarito tem as 21 notas", () => {
    expect(Object.keys(manifesto)).toHaveLength(21);
  });

  for (const [arquivo, causa] of Object.entries(manifesto)) {
    it(`${arquivo}: ${causa ?? "sem pendência"}`, async () => {
      const xml = ler(arquivo);
      const r = await analisar(notaDe(xml), xml);
      expect(r.versaoMotor.regimeRegular).not.toBeNull();
      if (causa === null) {
        expect(r.resultado).toBe("conforme");
        expect(r.pendencias).toEqual([]);
        expect(r.simulado).toBe(arquivo.includes("2027"));
      } else if (causa === "manual") {
        expect(r.resultado).toBe("nao_apurado");
        expect(r.naoApurado.map((n) => n.motivo)).toEqual(["nfse_prestador_do_simples"]);
      } else {
        expect(codigos(r)).toEqual([ESPERADO[causa]]);
        expect(r.resultado).toBe("com_pendencia");
      }
    });
  }
});

/** A nota correta com `quantos` itens iguais ao primeiro. O total deixa de fechar, e tudo bem: aqui só se mede o tempo. */
function comItens(nota: NotaLida, quantos: number): NotaLida {
  const [primeiro] = nota.itens;
  if (!primeiro) throw new Error("amostra sem item");
  return { ...nota, itens: Array.from({ length: quantos }, (_, i) => ({ ...primeiro, n: i + 1 })) };
}

/** Como o worker: `ANALISE_CONCORRENCIA` consumidores iguais (8 por padrão), cada um uma nota por vez. */
async function emLacos<T>(total: number, lacos: number, fazer: (i: number) => Promise<T>) {
  let proxima = 0;
  const saidas: T[] = [];
  await Promise.all(
    Array.from({ length: lacos }, async () => {
      while (proxima < total) {
        const i = proxima++;
        saidas[i] = await fazer(i);
      }
    }),
  );
  return saidas;
}

describe("carga", () => {
  const xml = ler("nota-18300-correta.xml");
  const correta = notaDe(xml);

  it("5.000 NF-e de 5 itens em até 90 s, com 8 laços", { timeout: 120_000 }, async () => {
    const nota = comItens(correta, 5);
    const inicio = performance.now();
    const saidas = await emLacos(5000, 8, (i) => analisar(nota, xml, i + 1));
    const segundos = (performance.now() - inicio) / 1000;
    console.log(`carga da 004: 5000 notas em ${segundos.toFixed(1)} s`);
    expect(saidas).toHaveLength(5000);
    expect(saidas.every((r) => r.versaoMotor.regimeRegular !== null)).toBe(true);
    expect(segundos).toBeLessThanOrEqual(90);
  });

  it("uma nota de 990 itens é analisada", { timeout: 60_000 }, async () => {
    const r = await analisar(comItens(correta, 990), xml);
    expect(r.itens).toHaveLength(990);
  });
});
