import type { Composicao } from "@conforma/dominio/relatorio";
import type { Content, TDocumentDefinitions, TableCell } from "pdfmake/interfaces";
import { gerarPdf } from "./gerador-pdf.ts";
import type { GeradorDePdf, Marca } from "./portas.ts";

const CINZA = "#4A5568";

function logoComoTexto(logo: NonNullable<Marca["logo"]>): string {
  const tipo = logo.tipo === "png" ? "image/png" : "image/jpeg";
  return `data:${tipo};base64,${Buffer.from(logo.bytes).toString("base64")}`;
}

function cartao(rotulo: string, valor: string, cor: string): Content {
  return {
    stack: [
      { text: valor, fontSize: 22, bold: true, color: cor },
      { text: rotulo, fontSize: 9 },
    ],
    margin: [8, 6, 8, 6],
  };
}

/** Desenha o que `compor` devolveu: nenhum texto nem número nasce aqui. */
export function montarDefinicao(
  c: Composicao,
  marca: Marca,
  comLogo: boolean,
  total: { paginas: number },
): TDocumentDefinitions {
  const cor = marca.corHex;
  const cabecalhoDaMarca: Content =
    comLogo && marca.logo
      ? { image: logoComoTexto(marca.logo), width: 48 }
      : {
          stack: [{ text: c.cabecalho.iniciais, fontSize: 22, bold: true, color: cor }],
        };

  const conteudo: Content[] = [
    {
      columns: [
        cabecalhoDaMarca,
        {
          stack: [
            { text: c.cabecalho.escritorio, bold: true, color: cor, fontSize: 14 },
            { text: c.cabecalho.competencia, fontSize: 9 },
          ],
          margin: [12, 4, 0, 0],
        },
      ],
    },
    { text: c.cabecalho.titulo, fontSize: 20, bold: true, margin: [0, 16, 0, 2] },
    { text: `${c.cabecalho.cliente} · CNPJ ${c.cabecalho.cnpj}`, fontSize: 10 },
  ];
  if (c.faixa) conteudo.push({ text: c.faixa, fontSize: 9, color: CINZA, margin: [0, 8, 0, 0] });
  for (const aviso of c.avisos)
    conteudo.push({ text: aviso, fontSize: 8, color: CINZA, margin: [0, 4, 0, 0] });

  if (c.placar) {
    conteudo.push(
      { text: c.placar.percentual, fontSize: 40, bold: true, color: cor, margin: [0, 14, 0, 0] },
      { text: c.placar.frase, fontSize: 11 },
    );
    if (c.placar.comparacao)
      conteudo.push({ text: c.placar.comparacao, fontSize: 10, margin: [0, 2, 0, 0] });
  }
  if (c.cartoes.length > 0) {
    conteudo.push({
      margin: [0, 12, 0, 12],
      table: {
        widths: c.cartoes.map(() => "*"),
        body: [c.cartoes.map((x) => cartao(x.rotulo, x.valor, cor))],
      },
      layout: "lightHorizontalLines",
    });
  }
  for (const linha of c.foraDaConferencia)
    conteudo.push({ text: linha, fontSize: 10, margin: [0, 2, 0, 0] });

  if (c.valorEmJogo) {
    conteudo.push(
      { text: "Valor em jogo", fontSize: 14, bold: true, margin: [0, 14, 0, 4] },
      { text: c.valorEmJogo.principal, fontSize: 11 },
      { text: c.valorEmJogo.explicacao, fontSize: 9, color: CINZA },
    );
    if (c.valorEmJogo.conferido) conteudo.push({ text: c.valorEmJogo.conferido, fontSize: 10 });
    if (c.valorEmJogo.projecao2027)
      conteudo.push({ text: c.valorEmJogo.projecao2027, fontSize: 10 });
    if (c.valorEmJogo.notaSimulada)
      conteudo.push({ text: c.valorEmJogo.notaSimulada, fontSize: 8, color: CINZA });
  }

  if (c.pendencias) {
    conteudo.push({
      text: "Pendências e como corrigir",
      fontSize: 14,
      bold: true,
      margin: [0, 14, 0, 4],
    });
    if (c.pendencias.vazio) conteudo.push({ text: c.pendencias.vazio, fontSize: 10 });
    for (const p of c.pendencias.itens) {
      conteudo.push({
        margin: [0, 4, 0, 4],
        unbreakable: true,
        stack: [
          {
            text: `${p.quantidade} · ${p.titulo}${p.simulado ? " (simulado)" : ""}`,
            bold: true,
            fontSize: 10,
          },
          { text: p.comoCorrigir, fontSize: 10 },
          { text: `${p.severidade}${p.valor ? ` · ${p.valor}` : ""}`, fontSize: 8, color: CINZA },
        ],
      });
    }
    if (c.pendencias.restantes) conteudo.push({ text: c.pendencias.restantes, fontSize: 10 });
  }
  if (c.faltando) {
    conteudo.push({ text: "Nota que falta", fontSize: 12, bold: true, margin: [0, 10, 0, 4] });
    for (const f of c.faltando.itens) conteudo.push({ text: f, fontSize: 10 });
    if (c.faltando.restantes) conteudo.push({ text: c.faltando.restantes, fontSize: 10 });
  }
  if (c.recado) {
    conteudo.push({
      margin: [0, 14, 0, 0],
      table: {
        widths: ["*"],
        body: [
          [
            {
              stack: [
                { text: c.recado.texto, fontSize: 10 },
                { text: c.recado.assinatura, bold: true, fontSize: 10, margin: [0, 6, 0, 0] },
              ],
              margin: [6, 6, 6, 6],
            },
          ],
        ],
      },
      layout: "lightHorizontalLines",
    });
  }
  if (c.anexo) {
    const cabecalho: TableCell[] = [
      "Modelo",
      "Número",
      "Série",
      "Emissão",
      "Situação",
      "Severidade",
    ].map((t) => ({ text: t, bold: true, fillColor: "#EEF2F7" }));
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
          widths: [40, 60, 40, 70, "*", 90],
          body: [
            cabecalho,
            ...c.anexo.linhas.map((l) => [
              l.modelo,
              l.numero,
              l.serie,
              l.emitidaEm,
              l.situacao,
              l.severidade,
            ]),
          ],
        },
        layout: "lightHorizontalLines",
      },
    );
    if (c.anexo.restantes)
      conteudo.push({ text: c.anexo.restantes, fontSize: 10, margin: [0, 4, 0, 0] });
  }

  return {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [40, 40, 40, 60],
    info: {
      title: c.cabecalho.titulo,
      author: marca.nome,
      producer: "Conforma",
      creator: "Conforma",
    },
    defaultStyle: { font: "IBMPlexSans", fontSize: 10 },
    content: conteudo,
    footer: (paginaAtual, totalDePaginas) => {
      total.paginas = totalDePaginas;
      return {
        margin: [40, 12, 40, 0],
        fontSize: 7,
        stack: [
          { text: `${c.rodape[0] ?? ""} · ${c.rodape[1] ?? ""}` },
          {
            columns: [
              { text: c.rodape[2] ?? "" },
              { text: `Página ${paginaAtual} de ${totalDePaginas}`, alignment: "right" },
            ],
          },
        ],
      };
    },
  };
}

/** pdfmake sobre `compor`. Logo que a biblioteca recusa sai como iniciais, sem derrubar a geração. */
export function criarGeradorDePdf(): GeradorDePdf {
  return {
    async gerar(c, marca) {
      const tentar = async (comLogo: boolean) => {
        const total = { paginas: 1 };
        const bytes = await gerarPdf(montarDefinicao(c, marca, comLogo, total));
        return { bytes: new Uint8Array(bytes), paginas: total.paginas };
      };
      if (!marca.logo) return { ...(await tentar(false)), logoOmitido: false };
      try {
        return { ...(await tentar(true)), logoOmitido: false };
      } catch {
        return { ...(await tentar(false)), logoOmitido: true };
      }
    },
  };
}
