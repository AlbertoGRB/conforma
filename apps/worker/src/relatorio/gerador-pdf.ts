import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import type { TDocumentDefinitions } from "pdfmake/interfaces";

// pdfmake 0.3 é CommonJS: o createRequire evita depender da interoperabilidade do import.
const exigir = createRequire(import.meta.url);
type Pdfmake = typeof import("pdfmake");
const pdfmake = exigir("pdfmake") as Pdfmake;

export const PASTA_DAS_FONTES = fileURLToPath(new URL("./fontes/", import.meta.url));

pdfmake.setFonts({
  IBMPlexSans: {
    normal: `${PASTA_DAS_FONTES}IBMPlexSans-Regular.ttf`,
    bold: `${PASTA_DAS_FONTES}IBMPlexSans-Bold.ttf`,
    italics: `${PASTA_DAS_FONTES}IBMPlexSans-Regular.ttf`,
    bolditalics: `${PASTA_DAS_FONTES}IBMPlexSans-Bold.ttf`,
  },
});

// O PDF só lê as fontes embutidas; nenhuma URL e nenhum outro arquivo local.
const RAIZ_DAS_FONTES = resolve(PASTA_DAS_FONTES);

/** Normaliza antes de comparar: `fontes/../x` resolve para fora da pasta e é recusado. */
export function caminhoDaFontePermitido(caminho: string): boolean {
  return resolve(caminho).startsWith(RAIZ_DAS_FONTES + sep);
}

pdfmake.setLocalAccessPolicy(caminhoDaFontePermitido);
pdfmake.setUrlAccessPolicy(() => false);

export function gerarPdf(definicao: TDocumentDefinitions): Promise<Buffer> {
  return pdfmake.createPdf(definicao).getBuffer();
}
