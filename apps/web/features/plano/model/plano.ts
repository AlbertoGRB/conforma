import {
  DIAS_DE_TOLERANCIA_DO_ATRASO,
  type CodigoPlano,
  type Conta,
  type Plano,
  type SituacaoCobranca,
  type SituacaoConta,
  type SobraAoDescer,
} from "@/shared/contratos/v1-plano";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarMoeda } from "@/shared/lib/formatacao";

export const CHAVES_DO_PLANO = {
  todas: ["plano"] as const,
  painel: ["plano", "painel"] as const,
  cobrancas: (pagina: number) => ["plano", "cobrancas", pagina] as const,
};

export const ROTULO_DA_SITUACAO_DA_CONTA: Record<SituacaoConta, string> = {
  teste: "Em teste",
  ativa: "Ativa",
  atrasada: "Pagamento em atraso",
  suspensa: "Suspensa",
  cancelada: "Cancelada",
};

export const TOM_DA_SITUACAO_DA_CONTA: Record<SituacaoConta, "info" | "sucesso" | "atencao"> = {
  teste: "info",
  ativa: "sucesso",
  atrasada: "atencao",
  suspensa: "atencao",
  cancelada: "atencao",
};

export const ROTULO_DA_COBRANCA: Record<SituacaoCobranca, string> = {
  pendente: "Em aberto",
  paga: "Paga",
  vencida: "Vencida",
  estornada: "Estornada",
  cancelada: "Cancelada",
};

export const TOM_DA_COBRANCA: Record<SituacaoCobranca, "sucesso" | "atencao" | "neutro"> = {
  pendente: "atencao",
  paga: "sucesso",
  vencida: "atencao",
  estornada: "neutro",
  cancelada: "neutro",
};

const FORMAS: Record<string, string> = { PIX: "Pix", BOLETO: "Boleto", CREDIT_CARD: "Cartão" };

export function rotuloDaForma(forma: string | null): string {
  if (!forma) return "A escolher na fatura";
  return FORMAS[forma.toUpperCase()] ?? forma;
}

export function precoPorMes(precoCentavos: number | null): string {
  return precoCentavos === null
    ? "Preço em definição"
    : `${formatarMoeda(precoCentavos / 100)} por mês`;
}

export function textoDeCnpjs(limite: number): string {
  return `até ${limite} CNPJs`;
}

export function textoDePessoas(limite: number | null): string {
  return limite === null
    ? "pessoas ilimitadas"
    : `${limite} ${limite === 1 ? "pessoa" : "pessoas"}`;
}

/** Dias inteiros que faltam até a data, contando o dia de hoje; nunca negativo. */
export function diasAte(data: string, hoje: Date): number {
  const restante = new Date(data).getTime() - hoje.getTime();
  return Math.max(0, Math.ceil(restante / 86_400_000));
}

/** Só abre fatura em https: o link vem do servidor, mas a tela não confia cegamente. */
export function linkSeguro(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function ehSubida(planos: Plano[], atual: CodigoPlano, novo: CodigoPlano): boolean {
  const limite = (c: CodigoPlano) => planos.find((p) => p.codigo === c)?.limiteCnpjs ?? 0;
  return limite(novo) > limite(atual);
}

export function sobraAoDescer(
  uso: { cnpjs: number; pessoas: number },
  plano: Plano,
): SobraAoDescer {
  return {
    cnpjs: Math.max(0, uso.cnpjs - plano.limiteCnpjs),
    pessoas: plano.limitePessoas === null ? 0 : Math.max(0, uso.pessoas - plano.limitePessoas),
  };
}

export function textoDaSobra(nomeDoPlano: string, sobra: SobraAoDescer): string {
  const partes = [
    sobra.cnpjs > 0 ? `${sobra.cnpjs} ${sobra.cnpjs === 1 ? "CNPJ" : "CNPJs"}` : null,
    sobra.pessoas > 0 ? `${sobra.pessoas} ${sobra.pessoas === 1 ? "pessoa" : "pessoas"}` : null,
  ].filter(Boolean);
  if (partes.length === 0) return `Não foi possível descer para o plano ${nomeDoPlano} agora.`;
  return `Para descer para o plano ${nomeDoPlano}, libere ${partes.join(" e ")} antes.`;
}

/** Texto das recusas de assinar, trocar e cancelar. O código decide; a mensagem do servidor é o resto. */
export function mensagemDaAcaoDoPlano(erro: unknown): string {
  if (erro instanceof ErroDeApi && erro.codigo === "REGRA_DE_NEGOCIO") {
    const tem = (codigo: string) => erro.detalhes.some((d) => d.codigo === codigo);
    if (tem("PRECO_EM_DEFINICAO")) {
      return "Este plano está com o preço em definição, por isso ainda não dá para assinar.";
    }
    if (tem("ASSINATURA_ATIVA")) {
      return 'Você já tem uma assinatura ativa. Para trocar de plano, use "Mudar para".';
    }
  }
  return mensagemParaPessoa(erro);
}

export type FaixaDaConta = {
  tom: "info" | "atencao" | "erro";
  titulo: string;
  texto: string;
  /** O botão da faixa: pagar a fatura em aberto ou escolher um plano. */
  acao: "pagar" | "assinar";
};

/** O aviso fixo no topo da área logada. Conta ativa e em dia não tem faixa. */
export function faixaDaConta(conta: Conta, hoje: Date): FaixaDaConta | null {
  switch (conta.situacao) {
    case "teste": {
      if (conta.somenteLeitura) {
        return {
          tom: "erro",
          titulo: "O teste grátis terminou",
          texto:
            "A conta está só para leitura: seus dados continuam aqui, mas importar, analisar e enviar ficam bloqueados até assinar um plano.",
          acao: "assinar",
        };
      }
      const dias = diasAte(conta.testeAte, hoje);
      const prazo =
        dias === 0
          ? "O teste grátis termina hoje."
          : dias === 1
            ? "Falta 1 dia do teste grátis."
            : `Faltam ${dias} dias do teste grátis.`;
      return {
        tom: dias <= 3 ? "atencao" : "info",
        titulo: prazo,
        texto: "Assine um plano antes do fim para continuar importando e analisando as notas.",
        acao: "assinar",
      };
    }
    case "atrasada":
      return {
        tom: "atencao",
        titulo: "Há uma fatura em atraso",
        texto: `Tudo continua funcionando por ${DIAS_DE_TOLERANCIA_DO_ATRASO} dias depois do vencimento. Depois disso, a conta fica só para leitura.`,
        acao: "pagar",
      };
    case "suspensa":
      return {
        tom: "erro",
        titulo: "Conta suspensa",
        texto:
          "O teste terminou ou uma fatura venceu há mais de 7 dias. Você pode ver tudo, mas importar, analisar e enviar ficam bloqueados até o pagamento. Os seus dados continuam guardados.",
        acao: "pagar",
      };
    case "cancelada":
      return {
        tom: "atencao",
        titulo: "Conta cancelada",
        texto:
          "A conta está só para leitura e a exportação continua liberada. Os dados são apagados 90 dias depois do cancelamento.",
        acao: "assinar",
      };
    case "ativa":
      return null;
  }
}
