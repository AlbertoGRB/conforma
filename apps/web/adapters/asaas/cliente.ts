/**
 * Cliente da API v3 do Asaas. Um arquivo só, sem importar nada do web, porque o worker usa o mesmo
 * (ele busca a cobrança antes de mudar a situação de qualquer conta).
 * Nenhuma mensagem de erro leva o corpo da resposta: ele pode trazer nome, CNPJ ou e-mail.
 */

export type OpcoesDoAsaas = {
  /** Sandbox: https://api-sandbox.asaas.com/v3 */
  url: string;
  chave: string;
  /** Padrão: 10 s. */
  timeoutMs?: number;
  /** Só os testes trocam. */
  buscar?: typeof fetch;
};

export class ErroDoAsaas extends Error {
  readonly status: number | null;
  /** Rede, timeout, 429 ou 5xx: vale tentar de novo. 4xx não. */
  readonly temporario: boolean;
  readonly codigo: string | null;
  constructor(mensagem: string, status: number | null, temporario: boolean, codigo?: string) {
    super(mensagem);
    this.name = "ErroDoAsaas";
    this.status = status;
    this.temporario = temporario;
    this.codigo = codigo ?? null;
  }
}

export type SituacaoDaCobranca = "pendente" | "paga" | "vencida" | "estornada" | "cancelada";

export type PagamentoDoAsaas = {
  id: string;
  clienteId: string;
  assinaturaId: string | null;
  valorCentavos: number;
  /** AAAA-MM-DD */
  vencimento: string;
  situacao: SituacaoDaCobranca;
  forma: string | null;
  linkFatura: string;
  /** AAAA-MM-DD */
  pagaEm: string | null;
};

export type AssinaturaDoAsaas = {
  id: string;
  clienteId: string;
  ativa: boolean;
  valorCentavos: number;
  /** AAAA-MM-DD */
  proximoVencimento: string | null;
};

export type NovaAssinatura = {
  clienteId: string;
  valorCentavos: number;
  /** AAAA-MM-DD */
  primeiroVencimento: string;
  descricao: string;
  /** O escritório, para conferir de volta no painel do Asaas. */
  referencia: string;
};

export interface PortaAsaas {
  criarCliente(dados: { nome: string; cnpj: string; email: string }): Promise<{ id: string }>;
  criarAssinatura(dados: NovaAssinatura): Promise<{ id: string }>;
  /** O valor novo vale das próximas faturas em diante; a que já foi gerada não muda. */
  mudarValorDaAssinatura(id: string, valorCentavos: number): Promise<void>;
  cancelarAssinatura(id: string): Promise<void>;
  buscarCobranca(id: string): Promise<PagamentoDoAsaas>;
  buscarAssinatura(id: string): Promise<AssinaturaDoAsaas>;
  /** A fatura mais antiga da assinatura, para devolver o link logo depois de assinar. */
  primeiraCobrancaDaAssinatura(id: string): Promise<PagamentoDoAsaas | null>;
}

/** Status do Asaas (PAYMENT_*) para a situação da cobrança do Conforma. */
export function situacaoDaCobrancaDoAsaas(status: string): SituacaoDaCobranca {
  switch (status) {
    case "RECEIVED":
    case "CONFIRMED":
    case "RECEIVED_IN_CASH":
      return "paga";
    case "OVERDUE":
      return "vencida";
    case "REFUNDED":
    case "REFUND_REQUESTED":
    case "REFUND_IN_PROGRESS":
    case "CHARGEBACK_REQUESTED":
    case "CHARGEBACK_DISPUTE":
    case "AWAITING_CHARGEBACK_REVERSAL":
      return "estornada";
    case "DELETED":
    case "CANCELLED":
      return "cancelada";
    default:
      // PENDING, AWAITING_RISK_ANALYSIS e qualquer status novo: ainda não é dinheiro na conta
      return "pendente";
  }
}

type Json = Record<string, unknown>;

const texto = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

function centavos(valor: unknown): number {
  if (typeof valor !== "number" || !Number.isFinite(valor)) {
    throw new ErroDoAsaas("Resposta do Asaas sem valor.", null, false);
  }
  return Math.round(valor * 100);
}

function paraPagamento(bruto: Json): PagamentoDoAsaas {
  const id = texto(bruto["id"]);
  const clienteId = texto(bruto["customer"]);
  const vencimento = texto(bruto["dueDate"]);
  const linkFatura = texto(bruto["invoiceUrl"]);
  if (!id || !clienteId || !vencimento || !linkFatura) {
    throw new ErroDoAsaas("Resposta do Asaas sem os campos da cobrança.", null, false);
  }
  const forma = texto(bruto["billingType"]);
  return {
    id,
    clienteId,
    assinaturaId: texto(bruto["subscription"]),
    valorCentavos: centavos(bruto["value"]),
    vencimento,
    situacao: situacaoDaCobrancaDoAsaas(String(bruto["status"] ?? "")),
    forma: forma && forma !== "UNDEFINED" ? forma : null,
    linkFatura,
    pagaEm: texto(bruto["paymentDate"]) ?? texto(bruto["clientPaymentDate"]),
  };
}

export function criarClienteDoAsaas(opcoes: OpcoesDoAsaas): PortaAsaas {
  const base = opcoes.url.replace(/\/+$/, "");
  const timeoutMs = opcoes.timeoutMs ?? 10_000;
  const buscar = opcoes.buscar ?? fetch;

  async function chamar(metodo: string, caminho: string, corpo?: Json): Promise<Json> {
    let resposta: Response;
    try {
      resposta = await buscar(`${base}${caminho}`, {
        method: metodo,
        headers: {
          "content-type": "application/json",
          "user-agent": "Conforma",
          access_token: opcoes.chave,
        },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (erro) {
      const estourou =
        erro instanceof Error && (erro.name === "TimeoutError" || erro.name === "AbortError");
      throw new ErroDoAsaas(
        estourou ? "O Asaas não respondeu a tempo." : "Não foi possível falar com o Asaas.",
        null,
        true,
      );
    }
    if (!resposta.ok) {
      const temporario = resposta.status === 429 || resposta.status >= 500;
      let codigo: string | undefined;
      try {
        const falha = (await resposta.json()) as { errors?: { code?: string }[] };
        codigo = falha.errors?.[0]?.code;
      } catch {
        // corpo que não é JSON: o status basta
      }
      throw new ErroDoAsaas(
        `O Asaas recusou a chamada (${resposta.status}).`,
        resposta.status,
        temporario,
        codigo,
      );
    }
    try {
      return (await resposta.json()) as Json;
    } catch {
      throw new ErroDoAsaas("Resposta do Asaas ilegível.", resposta.status, false);
    }
  }

  function exigirId(resposta: Json): { id: string } {
    const id = texto(resposta["id"]);
    if (!id) throw new ErroDoAsaas("Resposta do Asaas sem id.", null, false);
    return { id };
  }

  return {
    async criarCliente({ nome, cnpj, email }) {
      return exigirId(await chamar("POST", "/customers", { name: nome, cpfCnpj: cnpj, email }));
    },

    async criarAssinatura(dados) {
      const resposta = await chamar("POST", "/subscriptions", {
        customer: dados.clienteId,
        // O escritório escolhe Pix, boleto ou cartão na fatura hospedada: nada de cartão passa por aqui.
        billingType: "UNDEFINED",
        value: dados.valorCentavos / 100,
        nextDueDate: dados.primeiroVencimento,
        cycle: "MONTHLY",
        description: dados.descricao,
        externalReference: dados.referencia,
      });
      return exigirId(resposta);
    },

    async mudarValorDaAssinatura(id, valorCentavos) {
      await chamar("PUT", `/subscriptions/${encodeURIComponent(id)}`, {
        value: valorCentavos / 100,
        updatePendingPayments: false,
      });
    },

    async cancelarAssinatura(id) {
      try {
        await chamar("DELETE", `/subscriptions/${encodeURIComponent(id)}`);
      } catch (erro) {
        // já removida no Asaas: o objetivo (parar de cobrar) está cumprido
        if (erro instanceof ErroDoAsaas && erro.status === 404) return;
        throw erro;
      }
    },

    async buscarCobranca(id) {
      return paraPagamento(await chamar("GET", `/payments/${encodeURIComponent(id)}`));
    },

    async buscarAssinatura(id) {
      const bruto = await chamar("GET", `/subscriptions/${encodeURIComponent(id)}`);
      const assinaturaId = exigirId(bruto).id;
      const clienteId = texto(bruto["customer"]);
      if (!clienteId) throw new ErroDoAsaas("Resposta do Asaas sem cliente.", null, false);
      return {
        id: assinaturaId,
        clienteId,
        ativa: bruto["status"] === "ACTIVE" && bruto["deleted"] !== true,
        valorCentavos: centavos(bruto["value"]),
        proximoVencimento: texto(bruto["nextDueDate"]),
      };
    },

    async primeiraCobrancaDaAssinatura(id) {
      const bruto = await chamar(
        "GET",
        `/subscriptions/${encodeURIComponent(id)}/payments?limit=10`,
      );
      const itens = Array.isArray(bruto["data"]) ? (bruto["data"] as Json[]) : [];
      const pagamentos = itens
        .map(paraPagamento)
        .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
      return pagamentos[0] ?? null;
    },
  };
}
