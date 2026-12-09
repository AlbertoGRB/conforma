import { describe, expect, it } from "vitest";
import { conferirAssinatura, lerNota } from "./index.ts";
import { assinarNotaDeTeste, gerarCertificadoDeTeste } from "./amostras/assinatura-de-teste.ts";
import { lerAmostra, renumerarNfe, renumerarNfse } from "./amostras/ler-amostra.ts";

const LOTE = 5000;
// A spec pede 5.000 notas em até 60 s no worker; o teste aceita metade disso para não ficar instável.
const LIMITE_EM_MS = 30_000;
// A conferência da XMLDSig custa ~10 ms por nota (xml-crypto); 1.000 notas bastam para medir a taxa.
const LOTE_ASSINADO = 1000;

describe("desempenho do leitor", () => {
  const nfe = lerAmostra("sinteticas", "nota-18300-correta.xml");
  const nfse = lerAmostra("sinteticas", "nota-500-nfse-correta.xml");

  it("lê 5.000 notas sintéticas, metade NF-e e metade NFS-e, dentro do limite", () => {
    const lote = Array.from({ length: LOTE }, (_, i) =>
      i % 2 === 0 ? renumerarNfe(nfe, i + 1) : renumerarNfse(nfse, i + 1),
    );
    const chaves = new Set<string>();

    const inicio = performance.now();
    for (const xml of lote) {
      const leitura = lerNota(xml);
      if (leitura.tipo !== "nota")
        throw new Error(`nota do lote não foi lida: ${JSON.stringify(leitura)}`);
      chaves.add(leitura.nota.chave);
    }
    const duracao = performance.now() - inicio;

    console.info(
      `leitura: ${LOTE} notas em ${(duracao / 1000).toFixed(2)} s (${Math.round(LOTE / (duracao / 1000))} notas/s)`,
    );
    expect(chaves.size).toBe(LOTE);
    expect(duracao).toBeLessThan(LIMITE_EM_MS);
  }, 120_000);

  it("lê e confere a assinatura de 1.000 notas, a parte cara da leitura, dentro do limite", () => {
    const certificado = gerarCertificadoDeTeste();
    const assinadas = Array.from({ length: 50 }, (_, i) =>
      assinarNotaDeTeste(
        i % 2 === 0 ? renumerarNfe(nfe, i + 1) : renumerarNfse(nfse, i + 1),
        certificado,
        i % 4 === 0,
      ),
    );

    const inicio = performance.now();
    let validas = 0;
    for (let i = 0; i < LOTE_ASSINADO; i++) {
      const xml = assinadas[i % assinadas.length]!;
      if (lerNota(xml).tipo === "nota" && conferirAssinatura(xml) === "valida") validas++;
    }
    const duracao = performance.now() - inicio;

    console.info(
      `leitura com assinatura: ${LOTE_ASSINADO} notas em ${(duracao / 1000).toFixed(2)} s (${Math.round(LOTE_ASSINADO / (duracao / 1000))} notas/s)`,
    );
    expect(validas).toBe(LOTE_ASSINADO);
    expect(duracao).toBeLessThan(LIMITE_EM_MS);
  }, 120_000);
});
