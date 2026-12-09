import type { Mensageiro } from "@conforma/dominio/mensagem";
import type { Registrador } from "../fila.ts";
import type { RepositorioDeCobranca } from "./portas.ts";

export type Aviso =
  | "teste_d3"
  | "teste_d1"
  | "fatura_vencida"
  | "conta_suspensa"
  | "conta_cancelada"
  | "exclusao_60"
  | "exclusao_85";

const TEXTOS: Record<Aviso, { assunto: string; texto: string }> = {
  teste_d3: {
    assunto: "Seu teste do Conforma termina em 3 dias",
    texto:
      "Seu teste grátis termina em 3 dias. Para continuar conferindo suas notas, escolha um plano em Configurações > Plano.",
  },
  teste_d1: {
    assunto: "Seu teste do Conforma termina amanhã",
    texto:
      "Seu teste grátis termina amanhã. Depois disso a conta fica só para leitura. Escolha um plano em Configurações > Plano.",
  },
  fatura_vencida: {
    assunto: "Fatura do Conforma vencida",
    texto:
      "A fatura do seu plano venceu ontem. O Conforma continua funcionando por 7 dias; depois a conta fica só para leitura. Pague pela fatura em Configurações > Plano.",
  },
  conta_suspensa: {
    assunto: "Sua conta do Conforma está só para leitura",
    texto:
      "Sua conta está só para leitura: não importamos, analisamos nem enviamos nada, e seus dados continuam guardados. Para voltar ao normal, regularize em Configurações > Plano.",
  },
  conta_cancelada: {
    assunto: "Cancelamento do Conforma confirmado",
    texto:
      "Sua assinatura foi cancelada e a conta está só para leitura. Você ainda pode exportar seus dados. Eles serão apagados 90 dias depois do cancelamento.",
  },
  exclusao_60: {
    assunto: "Seus dados no Conforma serão apagados em 30 dias",
    texto:
      "Faz 60 dias que a conta foi cancelada. Seus dados serão apagados em 30 dias. Para manter, assine um plano em Configurações > Plano antes disso.",
  },
  exclusao_85: {
    assunto: "Seus dados no Conforma serão apagados em 5 dias",
    texto:
      "Faz 85 dias que a conta foi cancelada. Seus dados serão apagados em 5 dias. Para manter, assine um plano em Configurações > Plano agora.",
  },
};

/** E-mail para quem é dono do escritório. O texto nunca leva nome, CNPJ nem valor. */
export function criarAvisador(deps: {
  repositorio: RepositorioDeCobranca;
  mensageiro: Mensageiro;
  log: Registrador;
}) {
  return async function avisarDonos(escritorioId: string, aviso: Aviso): Promise<void> {
    const donos = await deps.repositorio.donos(escritorioId);
    const { assunto, texto } = TEXTOS[aviso];
    for (const membroUsuarioId of donos) {
      try {
        await deps.mensageiro.enfileirar({
          escritorioId,
          tipo: "alerta",
          destino: { membroUsuarioId },
          preferencia: "email",
          assunto,
          texto,
          chaveDeduplicacao: `cobranca:${aviso}`,
        });
        deps.log("aviso_de_cobranca_enfileirado", { aviso });
      } catch (erro) {
        // O aviso não pode desfazer a mudança de situação, que já foi gravada.
        deps.log("aviso_de_cobranca_falhou", {
          aviso,
          tipoDoErro: erro instanceof Error ? erro.name : typeof erro,
        });
      }
    }
  };
}

export type Avisar = ReturnType<typeof criarAvisador>;
