import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import type {
  MotivoDeFalhaDoRelatorio,
  SituacaoDoRelatorio,
} from "@/shared/contratos/v1-relatorio";

const FRASES: Record<string, string> = {
  SEM_NOTAS_CONFERIDAS:
    "Este cliente ainda não tem nenhuma nota conferida nesta competência, então não há percentual para mostrar. Importe e confira as notas primeiro.",
  COMPETENCIA_FUTURA: "Esta competência ainda não começou. Escolha o mês atual ou um anterior.",
  CLIENTE_INATIVO:
    "Este cliente está pausado ou arquivado. Reative o cadastro para gerar o relatório.",
  RASCUNHO_VENCIDO:
    "Este rascunho venceu, porque passou de 24 horas. Crie um novo rascunho para gerar o relatório.",
  RECADO_COM_DADO_PESSOAL:
    "O recado parece ter CPF, e-mail ou telefone. Tire esses dados e salve de novo.",
  SITUACAO_INVALIDA:
    "Este relatório não está no estado certo para esta ação. Atualize a página para ver como ele está.",
  CONTA_SUSPENSA:
    "A conta está só para leitura (suspensa, cancelada ou com o teste vencido), então não dá para criar nem gerar relatórios agora. Veja o motivo em Configurações, na aba Plano. Baixar os relatórios já gerados continua liberado.",
};

/** A frase da tela para cada erro: o código em `detalhes[0].codigo` decide, a mensagem do servidor não. */
export function mensagemDoRelatorio(erro: unknown): string {
  if (erro instanceof ErroDeApi) {
    if (erro.status === 403) return "O seu acesso não permite fazer isto com relatórios.";
    if (erro.status === 404) return "Não encontramos este relatório ou este cliente.";
    if (erro.codigo === "REGRA_DE_NEGOCIO") {
      const detalhe = erro.detalhes[0];
      if (detalhe?.codigo === "ANALISE_EM_ANDAMENTO") {
        const quantas = Number(detalhe.campo);
        const parte =
          Number.isInteger(quantas) && quantas > 0
            ? quantas === 1
              ? "1 nota ainda está sendo analisada"
              : `${quantas.toLocaleString("pt-BR")} notas ainda estão sendo analisadas`
            : "Ainda há notas sendo analisadas";
        return `${parte}. A análise leva alguns minutos: tente de novo daqui a pouco.`;
      }
      const frase = detalhe ? FRASES[detalhe.codigo] : undefined;
      if (frase) return frase;
    }
  }
  return mensagemParaPessoa(erro);
}

export const FRASE_DA_FALHA: Record<MotivoDeFalhaDoRelatorio, string> = {
  conta_sem_acesso: "A conta estava sem acesso na hora de gerar.",
  erro_ao_montar: "Não foi possível montar o PDF.",
  pdf_grande_demais: "O PDF ficou grande demais. Tire a lista de notas e tente de novo.",
  armazenamento: "Não foi possível guardar o PDF.",
  tempo_esgotado: "A geração demorou mais que o esperado.",
};

export const ROTULO_ORIGEM_DO_RECADO = {
  ia: "Texto sugerido",
  reserva: "Texto padrão",
  editado: "editado",
} as const;

export const ROTULO_SITUACAO_DO_RELATORIO: Record<SituacaoDoRelatorio, string> = {
  rascunho: "Rascunho",
  na_fila: "Na fila para gerar",
  gerando: "Gerando o PDF",
  pronto: "Pronto",
  falhou: "Falhou",
};
