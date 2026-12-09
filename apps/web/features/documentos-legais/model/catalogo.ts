import { dpa } from "./dpa";
import { privacidade } from "./privacidade";
import { termos } from "./termos";
import type { Bloco, DocumentoLegal } from "./tipos";

/** Mesma versão que o aceite grava (features/escritorio) e que o servidor confere. */
export const VERSAO_LEGAL = "2026-11-24";

export const AVISO_DE_RASCUNHO =
  "Rascunho técnico. Revisão jurídica recomendada antes de publicar.";

export const DOCUMENTOS_LEGAIS: Record<DocumentoLegal["slug"], DocumentoLegal> = {
  termos,
  privacidade,
  dpa,
};

export const PADRAO_DE_LACUNA = /\[\[PREENCHER:[^\]]*\]\]/g;

function textosDoBloco(bloco: Bloco): string[] {
  switch (bloco.tipo) {
    case "paragrafo":
    case "subtitulo":
      return [bloco.texto];
    case "lista":
      return bloco.itens;
    case "tabela":
      return bloco.linhas.flat();
  }
}

/** Todas as lacunas `[[PREENCHER: ...]]` de um documento, para o relatório de pendências. */
export function lacunasDoDocumento(documento: DocumentoLegal): string[] {
  return documento.secoes
    .flatMap((s) => s.blocos.flatMap(textosDoBloco))
    .flatMap((texto) => texto.match(PADRAO_DE_LACUNA) ?? []);
}
