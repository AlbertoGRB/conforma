import {
  ARQUIVOS_POR_LOTE,
  TAMANHO_MAXIMO_DO_LOTE,
  type TIPOS_DE_ARQUIVO,
} from "@/shared/contratos/v1-entrada";
import { formatarTamanho } from "@/shared/lib/tamanho-de-arquivo";

export type TipoEnviavel = Extract<
  (typeof TIPOS_DE_ARQUIVO)[number],
  "application/zip" | "text/xml"
>;
export type ArquivoEscolhido = { arquivo: File; tipo: TipoEnviavel };

/** O navegador nem sempre informa o tipo (ZIP no Windows, por exemplo), então vale a extensão. */
export function tipoDoArquivo(nome: string): TipoEnviavel | null {
  const minusculo = nome.toLowerCase();
  if (minusculo.endsWith(".zip")) return "application/zip";
  if (minusculo.endsWith(".xml")) return "text/xml";
  return null;
}

export type Selecao = { ok: true; aceitos: ArquivoEscolhido[] } | { ok: false; erro: string };

/** Confere o que a pessoa soltou antes de pedir o lote: tipo, quantidade e tamanho do contrato. */
export function conferirSelecao(arquivos: File[]): Selecao {
  const aceitos: ArquivoEscolhido[] = [];
  for (const arquivo of arquivos) {
    const tipo = tipoDoArquivo(arquivo.name);
    if (tipo && arquivo.size > 0) aceitos.push({ arquivo, tipo });
  }

  if (aceitos.length === 0) {
    return {
      ok: false,
      erro: "Escolha um arquivo ZIP ou arquivos XML. Os outros tipos não são aceitos.",
    };
  }
  if (aceitos.length > ARQUIVOS_POR_LOTE) {
    return {
      ok: false,
      erro: `Cada envio aceita até ${ARQUIVOS_POR_LOTE} arquivos. Junte as notas em um ZIP ou envie em partes.`,
    };
  }
  const total = aceitos.reduce((soma, a) => soma + a.arquivo.size, 0);
  if (total > TAMANHO_MAXIMO_DO_LOTE) {
    return {
      ok: false,
      erro: `Cada envio aceita até ${formatarTamanho(TAMANHO_MAXIMO_DO_LOTE)} no total. Envie em partes.`,
    };
  }
  return { ok: true, aceitos };
}
