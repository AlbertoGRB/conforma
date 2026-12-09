import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import type {
  MotivoDeFalhaDaExportacao,
  SituacaoDaExportacao,
} from "@/shared/contratos/v1-exportacao";

export const ROTULO_DA_SITUACAO_DA_EXPORTACAO: Record<SituacaoDaExportacao, string> = {
  na_fila: "Na fila",
  gerando: "Gerando",
  pronta: "Pronta",
  falhou: "Falhou",
  expirada: "Expirada",
};

export const TOM_DA_SITUACAO_DA_EXPORTACAO: Record<
  SituacaoDaExportacao,
  "neutro" | "info" | "sucesso" | "atencao"
> = {
  na_fila: "info",
  gerando: "info",
  pronta: "sucesso",
  falhou: "atencao",
  expirada: "neutro",
};

export const FRASE_DA_FALHA_DA_EXPORTACAO: Record<MotivoDeFalhaDaExportacao, string> = {
  erro_ao_montar: "Não foi possível montar o arquivo. Peça de novo.",
  armazenamento: "Não foi possível guardar o arquivo. Peça de novo.",
  tempo_esgotado: "A exportação demorou demais. Peça de novo.",
};

/** "1,5 MB", "820 KB". Arquivo sem tamanho (ainda não gerado) fica sem texto. */
export function formatarTamanho(bytes: number | null): string {
  if (bytes === null) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb).toLocaleString("pt-BR")} KB`;
  return `${(kb / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

export function mensagemDaExportacao(erro: unknown): string {
  if (erro instanceof ErroDeApi) {
    if (erro.codigo === "LIMITE") {
      return "Você já pediu 3 exportações hoje. Tente de novo amanhã, ou baixe uma das que já estão prontas.";
    }
    if (erro.status === 403) return "Só o dono do escritório pode exportar os dados.";
    if (erro.status === 404) return "Não encontramos esta exportação.";
    if (erro.detalhes[0]?.codigo === "SITUACAO_INVALIDA") {
      return "Este arquivo não está mais disponível. Peça uma nova exportação.";
    }
  }
  return mensagemParaPessoa(erro);
}
