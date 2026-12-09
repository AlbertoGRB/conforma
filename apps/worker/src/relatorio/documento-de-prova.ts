import type { Content, TDocumentDefinitions, TableCell } from "pdfmake/interfaces";

export const TEXTOS_DE_PROVA = {
  titulo: "Relatório de conformidade",
  escritorio: "Escritório Exemplo Ltda",
  rodapeMotor: "Conferido com os motores oficiais da Receita Federal",
  rodapeRegras: "Regras Conforma versão 1.0.0",
  rodapeDados: "Dados de 25/11/2026 às 08:30",
  comAcento: [
    "Conformidade",
    "ação",
    "não apurado",
    "São Paulo",
    "R$ 1.234,56",
    "Pendências e como corrigir",
    "Correções feitas",
  ],
} as const;

// Os tipos do pdfmake pedem a imagem como texto (dataURL); o pdfmake devolve os bytes na hora de embutir.
function comoDataUrl(tipo: "image/png" | "image/jpeg", bytes: Buffer): string {
  return `data:${tipo};base64,${bytes.toString("base64")}`;
}

const COR_DA_MARCA = "#1F4E8C";
const SEVERIDADES = ["bloqueia", "corrigir", "revisar"] as const;

function cartao(rotulo: string, valor: string): Content {
  return {
    stack: [
      { text: valor, fontSize: 22, bold: true, color: COR_DA_MARCA },
      { text: rotulo, fontSize: 9 },
    ],
    margin: [8, 6, 8, 6],
  };
}

function linhasDoAnexo(quantidade: number): TableCell[][] {
  const cabecalho: TableCell[] = [
    "Modelo",
    "Número",
    "Série",
    "Emissão",
    "Situação",
    "Severidade",
  ].map((texto) => ({ text: texto, bold: true, fillColor: "#EEF2F7" }));
  const corpo: TableCell[][] = [];
  for (let i = 0; i < quantidade; i += 1) {
    corpo.push([
      "NF-e",
      String(18_000 + i),
      "1",
      `${String((i % 28) + 1).padStart(2, "0")}/10/2026`,
      "pendência aberta",
      SEVERIDADES[i % SEVERIDADES.length] as string,
    ]);
  }
  return [cabecalho, ...corpo];
}

export type OpcoesDoDocumento = {
  /** Linhas do anexo de notas; zero tira o anexo. */
  linhas: number;
  logoPng: Buffer;
  logoJpg: Buffer;
};

/** Documento fictício com o leiaute da spec 007: só dado inventado, nada de cliente real. */
export function montarDocumentoDeProva(opcoes: OpcoesDoDocumento): TDocumentDefinitions {
  const conteudo: Content[] = [
    {
      columns: [
        { image: comoDataUrl("image/png", opcoes.logoPng), width: 48 },
        { image: comoDataUrl("image/jpeg", opcoes.logoJpg), width: 48, margin: [8, 0, 0, 0] },
        {
          stack: [
            { text: TEXTOS_DE_PROVA.escritorio, bold: true, color: COR_DA_MARCA, fontSize: 14 },
            { text: "novembro de 2026", fontSize: 9 },
          ],
          margin: [12, 4, 0, 0],
        },
      ],
    },
    { text: TEXTOS_DE_PROVA.titulo, fontSize: 20, bold: true, margin: [0, 16, 0, 2] },
    { text: "Cliente Exemplo Comércio Ltda · CNPJ 12.345.678/0001-90 · São Paulo", fontSize: 10 },
    { text: "Conformidade", fontSize: 11, bold: true, margin: [0, 14, 0, 0] },
    { text: "86,2%", fontSize: 40, bold: true, color: COR_DA_MARCA, margin: [0, 16, 0, 0] },
    { text: "das notas conferidas estão em conformidade. Em outubro era 84,0%.", fontSize: 11 },
    {
      margin: [0, 12, 0, 12],
      table: {
        widths: ["*", "*", "*", "*"],
        body: [
          [
            cartao("Notas conferidas", "412"),
            cartao("Notas com risco de recusa apontadas", "2"),
            cartao("Correções feitas", "48"),
            cartao("Notas ainda com pendência", "9"),
          ],
        ],
      },
      layout: "lightHorizontalLines",
    },
    {
      text: "3 notas ainda não puderam ser conferidas automaticamente (não apurado).",
      fontSize: 10,
    },
    {
      text: "R$ 1.234,56 em diferença de imposto apontada e ainda aberta, ação recomendada: corrigir o cadastro.",
      fontSize: 10,
      margin: [0, 6, 0, 0],
    },
    { text: "Pendências e como corrigir", fontSize: 14, bold: true, margin: [0, 14, 0, 4] },
    {
      text: "Nota sem os campos do novo imposto: o cadastro do produto ou do serviço no sistema precisa ser completado.",
      fontSize: 10,
    },
  ];

  if (opcoes.linhas > 0) {
    conteudo.push(
      {
        text: "Lista de notas, em anexo",
        fontSize: 14,
        bold: true,
        margin: [0, 14, 0, 4],
        pageBreak: "before",
      },
      {
        fontSize: 9,
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: [40, 60, 40, 70, "*", 70],
          body: linhasDoAnexo(opcoes.linhas),
        },
        layout: "lightHorizontalLines",
      },
    );
  }

  return {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [40, 40, 40, 60],
    info: {
      title: TEXTOS_DE_PROVA.titulo,
      author: TEXTOS_DE_PROVA.escritorio,
      producer: "Conforma",
      creator: "Conforma",
    },
    defaultStyle: { font: "IBMPlexSans", fontSize: 10 },
    content: conteudo,
    footer: (paginaAtual, totalDePaginas) => ({
      margin: [40, 12, 40, 0],
      fontSize: 7,
      stack: [
        { text: `${TEXTOS_DE_PROVA.rodapeMotor} · ${TEXTOS_DE_PROVA.rodapeRegras}` },
        {
          columns: [
            { text: TEXTOS_DE_PROVA.rodapeDados },
            { text: `Página ${paginaAtual} de ${totalDePaginas}`, alignment: "right" },
          ],
        },
      ],
    }),
  };
}
