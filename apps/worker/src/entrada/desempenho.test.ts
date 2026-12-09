import { describe, expect, it } from "vitest";
import {
  renumerarNfe,
  renumerarNfse,
} from "../../../../packages/dominio/src/nota/amostras/ler-amostra.ts";
import { processarLote } from "./lote.ts";
import { criarArmazenamentoFalso, criarRepositorioFalso, ESCRITORIO } from "./testes/falsas.ts";
import { NFE_BASE, NFSE_BASE } from "./testes/notas.ts";
import { montarZip } from "./testes/zip-falso.ts";

const LOTE = "aaaaaaaa-0000-4000-8000-000000000009";
const NOTAS = 5000;
// A spec pede 5.000 notas em até 60 s; o teste exige metade disso para sobrar folga na CI.
const LIMITE_DO_RESUMO_EM_MS = 30_000;

async function rodar(prazoDasAssinaturasEmMs: number) {
  const xmls = Array.from({ length: NOTAS }, (_, i) =>
    i % 2 === 0 ? renumerarNfe(NFE_BASE, i + 1) : renumerarNfse(NFSE_BASE, i + 1),
  );
  const zip = montarZip(xmls.map((xml, i) => ({ nome: `${i}.xml`, dados: Buffer.from(xml) })));
  const repo = criarRepositorioFalso(
    [
      {
        id: LOTE,
        escritorioId: ESCRITORIO,
        origem: "upload",
        situacao: "na_fila",
        linkEnvioId: null,
        liberado: false,
      },
    ],
    // os dois emitentes das amostras já são clientes: o lote mede leitura, gravação e fila
    [["11111111000111"]],
  );
  const armazenamento = criarArmazenamentoFalso();
  armazenamento.arquivos.set(`entrada|${ESCRITORIO}/${LOTE}/0001-notas.zip`, zip);

  const inicio = performance.now();
  await processarLote(
    { repo, armazenamento, log: () => {}, agora: () => new Date(), prazoDasAssinaturasEmMs },
    { loteId: LOTE, idRequisicao: "req" },
  );
  const fim = performance.now();
  return { repo, resumoEmMs: repo.concluidoEm.get(LOTE)! - inicio, totalEmMs: fim - inicio };
}

describe("desempenho do worker", () => {
  it("fecha o resumo de 5.000 notas bem antes de 60 s, sem esperar a conferência das assinaturas", async () => {
    const { repo, resumoEmMs, totalEmMs } = await rodar(2_000);
    console.info(
      `worker: resumo de ${NOTAS} notas em ${(resumoEmMs / 1000).toFixed(2)} s; ` +
        `com a conferência limitada a 2 s, tudo em ${(totalEmMs / 1000).toFixed(2)} s`,
    );
    expect(repo.lotes.get(LOTE)!.resumo).toMatchObject({
      recebidos: NOTAS,
      lidas: NOTAS,
      duplicadas: 0,
    });
    expect(repo.analises).toHaveLength(NOTAS);
    expect(resumoEmMs).toBeLessThan(LIMITE_DO_RESUMO_EM_MS);
    // o que a conferência não alcançou continua "ausente", nunca "válida"
    expect(repo.assinaturas.size).toBeGreaterThan(0);
    expect(repo.assinaturas.size).toBeLessThan(NOTAS);
    expect([...repo.assinaturas.values()].includes("valida")).toBe(false);
  }, 120_000);

  it.skipIf(!process.env["CONFORMA_DESEMPENHO_LONGO"])(
    "confere as 5.000 assinaturas depois do resumo",
    async () => {
      const { repo, resumoEmMs, totalEmMs } = await rodar(600_000);
      console.info(
        `worker: resumo em ${(resumoEmMs / 1000).toFixed(2)} s, assinaturas até ${(totalEmMs / 1000).toFixed(2)} s`,
      );
      expect(repo.assinaturas.size).toBe(NOTAS);
      expect(resumoEmMs).toBeLessThan(LIMITE_DO_RESUMO_EM_MS);
    },
    900_000,
  );
});
