import type { SituacaoDoAviso } from "@/shared/contratos/v1-aviso";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";

/** Uma frase própria para cada recusa de regra do servidor. O código decide; a frase é só para ler. */
const FRASE_DA_REGRA: Record<string, string> = {
  CLIENTE_INATIVO: "Este cliente não está ativo, então não dá para avisá-lo.",
  CONTATO_NAO_RECEBE_AVISOS:
    "Este contato não recebe avisos. Escolha outro ou mude isso no cadastro.",
  CONTATO_SEM_CANAL:
    "Este contato não tem telefone nem e-mail que sirvam para o aviso. Complete o cadastro.",
  NADA_PARA_AVISAR: "Não há pendência aberta nos itens escolhidos. Atualize a tela.",
  TEXTO_COM_DADO_PESSOAL:
    "O texto tem algo que parece CPF, CNPJ ou chave de acesso. Tire isso e envie de novo.",
};

export function fraseDoErroDoAviso(erro: unknown): string {
  if (erro instanceof ErroDeApi) {
    if (erro.codigo === "LIMITE") {
      return "Muitos textos pedidos em pouco tempo. Espere um instante e tente de novo.";
    }
    if (erro.codigo === "NAO_ENCONTRADO") {
      return "Não achamos o cliente, o contato ou o item. Atualize a tela.";
    }
    const regra = erro.detalhes[0]?.codigo;
    if (erro.codigo === "REGRA_DE_NEGOCIO" && regra && regra in FRASE_DA_REGRA) {
      return FRASE_DA_REGRA[regra]!;
    }
  }
  return mensagemParaPessoa(erro);
}

export const ROTULO_DA_SITUACAO: Record<SituacaoDoAviso, string> = {
  pedido: "Pedido recebido",
  na_fila: "Na fila",
  enviada: "Enviada",
  entregue: "Entregue",
  lida: "Lida",
  caiu_para_email: "Enviada por e-mail",
  falhou: "Falhou",
  descartada: "Descartada",
};

export const AJUDA_DA_SITUACAO: Partial<Record<SituacaoDoAviso, string>> = {
  pedido: "O aviso foi pedido e está chegando ao Mensageiro.",
  caiu_para_email: "O WhatsApp não funcionou e o aviso foi por e-mail.",
  descartada: "O contato deixou de receber avisos antes do envio.",
};

export function fraseDaFalha(motivo: string | null): string {
  if (motivo === "contato_removido") return "O contato foi removido antes do envio.";
  if (motivo === "nao_enfileirado") return "O aviso não chegou a ser enviado em 24 horas.";
  return "Não deu para enviar o aviso.";
}

/** Em andamento: vale perguntar de novo ao servidor. */
export const SITUACOES_EM_ANDAMENTO: SituacaoDoAviso[] = ["pedido", "na_fila", "enviada"];
