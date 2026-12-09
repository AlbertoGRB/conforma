import { vi, type Mock } from "vitest";
import type { PagamentoDoAsaas, PortaAsaas } from "@/adapters/asaas/cliente";
import { ESCRITORIO_A, type Falsas } from "../../testes/falsas";
import type {
  AssinaturaCompleta,
  CobrancaLinha,
  DependenciasDoPlano,
  NovaCobranca,
  PlanoLinha,
} from "../portas";

export const TOKEN_DO_WEBHOOK = "token-do-webhook-so-de-teste";

export const PLANOS_DE_TESTE: PlanoLinha[] = [
  {
    codigo: "essencial",
    nome: "Essencial",
    limiteCnpjs: 20,
    limitePessoas: 2,
    precoCentavos: 14900,
    recursos: ["conferencia"],
    ordem: 1,
  },
  {
    codigo: "escritorio",
    nome: "Escritório",
    limiteCnpjs: 60,
    limitePessoas: 6,
    precoCentavos: 29790,
    recursos: ["conferencia", "previa_2027"],
    ordem: 2,
  },
  {
    codigo: "carteira",
    nome: "Carteira",
    limiteCnpjs: 150,
    limitePessoas: null,
    precoCentavos: null,
    recursos: ["conferencia", "captura_automatica"],
    ordem: 3,
  },
];

export const PAGAMENTO_PENDENTE: PagamentoDoAsaas = {
  id: "pay_080225913251",
  clienteId: "cus_000005401844",
  assinaturaId: "sub_vqzkjvhg6l3b0t4e",
  valorCentavos: 29790,
  vencimento: "2026-12-08",
  situacao: "pendente",
  forma: null,
  linkFatura: "https://sandbox.asaas.com/i/080225913251",
  pagaEm: null,
};

export type FalsasDoPlano = DependenciasDoPlano & {
  dados: {
    planos: PlanoLinha[];
    assinatura: AssinaturaCompleta;
    cobrancas: (CobrancaLinha & { asaasId: string })[];
    uso: { cnpjs: number; pessoas: number };
    eventos: Map<string, { tipo: string; objetoId: string | null; processado: boolean }>;
    fila: string[];
  };
  asaas: () => PortaAsaas;
  chamadasAoAsaas: {
    criarCliente: Mock<PortaAsaas["criarCliente"]>;
    criarAssinatura: Mock<PortaAsaas["criarAssinatura"]>;
    mudarValorDaAssinatura: Mock<PortaAsaas["mudarValorDaAssinatura"]>;
    cancelarAssinatura: Mock<PortaAsaas["cancelarAssinatura"]>;
    primeiraCobrancaDaAssinatura: Mock<PortaAsaas["primeiraCobrancaDaAssinatura"]>;
  };
  /** A cobrança que o Asaas "devolve" para o escritório, quando alguém assina. */
  pagamentoDaPrimeiraFatura: { atual: PagamentoDoAsaas | null };
};

/**
 * O módulo de planos em memória: sem banco e sem rede. Também liga a conta da base (`falsas.conta`)
 * à assinatura gravada, para a rota devolver a situação que ficou depois de cada mudança.
 */
export function criarFalsasDoPlano(base: Falsas): FalsasDoPlano {
  const dados: FalsasDoPlano["dados"] = {
    planos: structuredClone(PLANOS_DE_TESTE),
    assinatura: {
      escritorioId: ESCRITORIO_A,
      plano: "escritorio",
      situacao: "teste",
      testeAte: "2026-12-08T12:00:00.000Z",
      planoProximo: null,
      proximoVencimento: null,
      canceladaEm: null,
      apagarEm: null,
      asaasClienteId: null,
      asaasAssinaturaId: null,
    },
    cobrancas: [],
    uso: { cnpjs: 10, pessoas: 1 },
    eventos: new Map(),
    fila: [],
  };
  const pagamentoDaPrimeiraFatura: FalsasDoPlano["pagamentoDaPrimeiraFatura"] = {
    atual: PAGAMENTO_PENDENTE,
  };
  const chamadasAoAsaas: FalsasDoPlano["chamadasAoAsaas"] = {
    criarCliente: vi.fn(async () => ({ id: "cus_000005401844" })),
    criarAssinatura: vi.fn(async () => ({ id: "sub_vqzkjvhg6l3b0t4e" })),
    mudarValorDaAssinatura: vi.fn(async () => {}),
    cancelarAssinatura: vi.fn(async () => {}),
    primeiraCobrancaDaAssinatura: vi.fn(async () => pagamentoDaPrimeiraFatura.atual),
  };
  const asaasFalso: PortaAsaas = {
    ...chamadasAoAsaas,
    buscarCobranca: vi.fn(async () => {
      throw new Error("as rotas não buscam cobrança: isso é do worker");
    }),
    buscarAssinatura: vi.fn(async () => {
      throw new Error("as rotas não buscam assinatura: isso é do worker");
    }),
  };

  base.conta.situacao = async () => dados.assinatura.situacao;

  return {
    dados,
    chamadasAoAsaas,
    pagamentoDaPrimeiraFatura,
    asaas: () => asaasFalso,
    tokenDoWebhook: () => TOKEN_DO_WEBHOOK,
    leitura: {
      planos: async () => dados.planos,
      assinatura: async (escritorioId) => {
        if (dados.assinatura.escritorioId !== escritorioId) return null;
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { asaasClienteId, asaasAssinaturaId, ...publica } = dados.assinatura;
        return publica;
      },
      uso: async () => dados.uso,
      cobrancas: async (_escritorioId, pagina, porPagina) => {
        const inicio = (pagina - 1) * porPagina;
        const itens = dados.cobrancas.slice(inicio, inicio + porPagina).map((c) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { asaasId, ...publica } = c;
          return publica;
        });
        return { itens, total: dados.cobrancas.length };
      },
    },
    assinaturas: {
      carregar: async (escritorioId) =>
        dados.assinatura.escritorioId === escritorioId ? { ...dados.assinatura } : null,
      guardar: async (_escritorioId, campos) => {
        Object.assign(dados.assinatura, campos);
      },
      cobrancaAberta: async () => {
        const aberta = dados.cobrancas.find(
          (c) => c.situacao === "pendente" || c.situacao === "vencida",
        );
        if (!aberta) return null;
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { asaasId, ...publica } = aberta;
        return publica;
      },
      guardarCobranca: async (_escritorioId, cobranca: NovaCobranca) => {
        dados.cobrancas.push({ ...cobranca, id: `cobranca-${dados.cobrancas.length + 1}` });
      },
    },
    eventos: {
      registrar: async ({ id, tipo, objetoId }) => {
        const existente = dados.eventos.get(id);
        if (existente) return { novo: false, processado: existente.processado };
        dados.eventos.set(id, { tipo, objetoId, processado: false });
        return { novo: true, processado: false };
      },
      enfileirar: async (eventoId) => {
        dados.fila.push(eventoId);
      },
    },
  };
}
