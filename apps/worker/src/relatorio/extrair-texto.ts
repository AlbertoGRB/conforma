import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

export type PdfLido = {
  paginas: string[];
  metadados: Record<string, unknown>;
  /** Imagens desenhadas na primeira página (o logo do escritório fica no topo dela). */
  imagensNaPrimeira: number;
  /** Cores de preenchimento usadas na primeira página, em "#rrggbb" minúsculo. */
  coresNaPrimeira: string[];
};

function paraHex(args: unknown[]): string {
  if (typeof args[0] === "string") return args[0].toLowerCase();
  return (
    "#" +
    (args as number[])
      .slice(0, 3)
      .map((v) =>
        Math.round(v <= 1 ? v * 255 : v)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** Só para teste: lê o texto de cada página e os metadados do PDF. */
export async function lerPdf(pdf: Buffer): Promise<PdfLido> {
  const tarefa = getDocument({
    data: new Uint8Array(pdf),
    useSystemFonts: false,
  });
  const documento = await tarefa.promise;
  try {
    const paginas: string[] = [];
    for (let n = 1; n <= documento.numPages; n += 1) {
      const pagina = await documento.getPage(n);
      const conteudo = await pagina.getTextContent();
      paginas.push(
        conteudo.items
          .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
          .join(""),
      );
    }
    const operacoes = await (await documento.getPage(1)).getOperatorList();
    const imagensNaPrimeira = operacoes.fnArray.filter(
      (f) => f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject,
    ).length;
    const coresNaPrimeira = [
      ...new Set(
        operacoes.fnArray.flatMap((f, i) =>
          f === OPS.setFillRGBColor ? [paraHex(operacoes.argsArray[i] as unknown[])] : [],
        ),
      ),
    ];
    const { info } = await documento.getMetadata();
    return {
      paginas,
      metadados: info as Record<string, unknown>,
      imagensNaPrimeira,
      coresNaPrimeira,
    };
  } finally {
    await tarefa.destroy();
  }
}
