import { describe, expect, it } from "vitest";
import { gerarPdf } from "./gerador-pdf.ts";
import { jpegFicticio, pngDeRuido } from "./imagens-de-prova.ts";
import { montarDocumentoDeProva } from "./documento-de-prova.ts";

// Metas da decisão 12 da spec 007.
const META = {
  p95SemAnexoMs: 5_000,
  p95ComAnexoMs: 15_000,
  tamanhoSemAnexoBytes: 600 * 1024,
  tamanhoComAnexoBytes: 2 * 1024 * 1024,
  tetoBytes: 5 * 1024 * 1024,
  vazamentoMb: 50,
};

const MB = 1024 * 1024;
const UM_MB_DE_LOGO = 1_000_000;

function percentil(valores: number[], p: number): number {
  const ordenados = [...valores].sort((a, b) => a - b);
  const indice = Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1);
  return ordenados[Math.max(0, indice)] as number;
}

async function medir(gerar: () => Promise<Buffer>) {
  const inicio = performance.now();
  const pdf = await gerar();
  return { ms: performance.now() - inicio, bytes: pdf.length };
}

function relatar(rotulo: string, tempos: number[], bytes: number) {
  const linha = {
    caso: rotulo,
    execucoes: tempos.length,
    p50_ms: Math.round(percentil(tempos, 50)),
    p95_ms: Math.round(percentil(tempos, 95)),
    max_ms: Math.round(Math.max(...tempos)),
    tamanho_kb: Math.round(bytes / 1024),
  };
  console.info(`[spike-pdf] ${JSON.stringify(linha)}`);
}

describe("desempenho do PDF", { timeout: 300_000 }, () => {
  it("sem anexo: p95 e tamanho dentro da meta", async () => {
    const logoPng = pngDeRuido(60);
    const logoJpg = jpegFicticio();
    const tempos: number[] = [];
    let bytes = 0;
    for (let i = 0; i < 20; i += 1) {
      const r = await medir(() =>
        gerarPdf(montarDocumentoDeProva({ linhas: 0, logoPng, logoJpg })),
      );
      tempos.push(r.ms);
      bytes = r.bytes;
    }
    relatar("sem_anexo", tempos, bytes);
    expect(percentil(tempos, 95)).toBeLessThan(META.p95SemAnexoMs);
    expect(bytes).toBeLessThan(META.tamanhoSemAnexoBytes);
  });

  it("maior caso (200 linhas, logo PNG de 1 MB e JPG): tempo e tamanho dentro da meta", async () => {
    const logoPng = pngDeRuido(578);
    const logoJpg = jpegFicticio();
    expect(logoPng.length).toBeGreaterThan(UM_MB_DE_LOGO * 0.9);
    const r = await medir(() =>
      gerarPdf(montarDocumentoDeProva({ linhas: 200, logoPng, logoJpg })),
    );
    relatar("maior_caso_1x", [r.ms], r.bytes);
    expect(r.ms).toBeLessThan(META.p95ComAnexoMs);
    expect(r.bytes).toBeLessThan(META.tamanhoComAnexoBytes);
  });

  it("pior caso (dois logos de 1 MB) fica abaixo do teto de 5 MB", async () => {
    const r = await medir(() =>
      gerarPdf(
        montarDocumentoDeProva({
          linhas: 200,
          logoPng: pngDeRuido(578),
          logoJpg: jpegFicticio(UM_MB_DE_LOGO),
        }),
      ),
    );
    relatar("pior_caso_2_logos_1mb", [r.ms], r.bytes);
    expect(r.bytes).toBeLessThan(META.tetoBytes);
  });

  it("20 PDFs seguidos do maior caso: tempo estável; memória sem vazamento linear", async () => {
    const logoPng = pngDeRuido(578);
    const logoJpg = jpegFicticio();
    const gerarUm = () =>
      medir(() => gerarPdf(montarDocumentoDeProva({ linhas: 200, logoPng, logoJpg })));
    const rss = () => process.memoryUsage().rss / MB;
    const limpar = async () => {
      globalThis.gc?.();
      await new Promise((resolve) => setTimeout(resolve, 300));
    };

    await limpar();
    const frio = rss();
    const tempos: number[] = [];
    let maiorBytes = 0;
    for (let i = 0; i < 20; i += 1) {
      const r = await gerarUm();
      tempos.push(r.ms);
      maiorBytes = Math.max(maiorBytes, r.bytes);
    }
    await limpar();
    const apos20 = rss();

    // O alocador do Node sobe em degraus nas primeiras dezenas de PDFs e depois estabiliza.
    for (let i = 0; i < 40; i += 1) await gerarUm();
    await limpar();
    const apos60 = rss();
    for (let i = 0; i < 40; i += 1) await gerarUm();
    await limpar();
    const apos100 = rss();

    relatar("maior_caso_20x", tempos, maiorBytes);
    console.info(
      `[spike-pdf] ${JSON.stringify({
        gc_exposto: typeof globalThis.gc === "function",
        rss_frio_mb: Math.round(frio),
        rss_apos_20_mb: Math.round(apos20),
        rss_apos_60_mb: Math.round(apos60),
        rss_apos_100_mb: Math.round(apos100),
        crescimento_20_mb: Math.round(apos20 - frio),
        crescimento_60_a_100_mb: Math.round(apos100 - apos60),
      })}`,
    );
    expect(percentil(tempos, 95)).toBeLessThan(META.p95ComAnexoMs);
    expect(maiorBytes).toBeLessThan(META.tamanhoComAnexoBytes);
    expect(apos100 - apos60).toBeLessThan(META.vazamentoMb);
  });
});
