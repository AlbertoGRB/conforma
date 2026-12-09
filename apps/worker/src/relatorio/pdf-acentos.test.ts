import { describe, expect, it } from "vitest";
import { lerPdf } from "./extrair-texto.ts";
import { gerarPdf } from "./gerador-pdf.ts";
import { jpegFicticio, pngDeRuido } from "./imagens-de-prova.ts";
import { TEXTOS_DE_PROVA, montarDocumentoDeProva } from "./documento-de-prova.ts";

async function gerarCasoPequeno() {
  const definicao = montarDocumentoDeProva({
    linhas: 200,
    logoPng: pngDeRuido(32),
    logoJpg: jpegFicticio(),
  });
  return gerarPdf(definicao);
}

describe("PDF de prova: acentos, rodapé e metadados", () => {
  it("gera um PDF válido com mais de uma página", async () => {
    const pdf = await gerarCasoPequeno();
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const lido = await lerPdf(pdf);
    expect(lido.paginas.length).toBeGreaterThan(1);
  });

  it("preserva os acentos do português no texto extraído", async () => {
    const lido = await lerPdf(await gerarCasoPequeno());
    const texto = lido.paginas.join("\n");
    for (const trecho of TEXTOS_DE_PROVA.comAcento) {
      expect(texto).toContain(trecho);
    }
  });

  it("escreve 'Página N de M' em toda página, com o M certo", async () => {
    const lido = await lerPdf(await gerarCasoPequeno());
    const total = lido.paginas.length;
    lido.paginas.forEach((pagina, indice) => {
      expect(pagina).toContain(`Página ${indice + 1} de ${total}`);
      expect(pagina).toContain(TEXTOS_DE_PROVA.rodapeMotor);
      expect(pagina).toContain(TEXTOS_DE_PROVA.rodapeRegras);
    });
  });

  it("traz só os metadados que a spec manda e nenhum nome de pessoa", async () => {
    const lido = await lerPdf(await gerarCasoPequeno());
    const m = lido.metadados;
    expect(m["Title"]).toBe(TEXTOS_DE_PROVA.titulo);
    expect(m["Author"]).toBe(TEXTOS_DE_PROVA.escritorio);
    expect(m["Producer"]).toBe("Conforma");
    expect(m["Creator"]).toBe("Conforma");
    expect(m["Subject"] ?? "").toBe("");
    expect(m["Keywords"] ?? "").toBe("");
  });
});
