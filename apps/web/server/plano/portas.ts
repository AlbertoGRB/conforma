import type { PortaAsaas, SituacaoDaCobranca } from "@/adapters/asaas/cliente";
import type { CodigoPlano, SituacaoConta } from "@/shared/contratos/v1-plano";

/** O que o módulo de planos precisa do mundo de fora. O contêiner fica em `dependencias.ts`. */

export type PlanoLinha = {
  codigo: CodigoPlano;
  nome: string;
  limiteCnpjs: number;
  limitePessoas: number | null;
  precoCentavos: number | null;
  recursos: string[];
  ordem: number;
};

export type AssinaturaLinha = {
  escritorioId: string;
  plano: CodigoPlano;
  /** A situação gravada; a que vale agora vem de `conta.situacao` (conta as datas). */
  situacao: SituacaoConta;
  testeAte: string;
  planoProximo: CodigoPlano | null;
  proximoVencimento: string | null;
  canceladaEm: string | null;
  apagarEm: string | null;
};
/** Só o servidor enxerga os ids do Asaas. */
export type AssinaturaCompleta = AssinaturaLinha & {
  asaasClienteId: string | null;
  asaasAssinaturaId: string | null;
};
export type CamposDaAssinatura = Partial<Omit<AssinaturaCompleta, "escritorioId" | "testeAte">>;

export type CobrancaLinha = {
  id: string;
  valorCentavos: number;
  vencimento: string;
  situacao: SituacaoDaCobranca;
  forma: string | null;
  linkFatura: string;
  pagaEm: string | null;
};
export type NovaCobranca = Omit<CobrancaLinha, "id"> & { asaasId: string };

/** Leitura com a sessão da pessoa: o RLS decide o que cada papel vê (analista não vê faturas). */
export interface LeituraDoPlano {
  planos(): Promise<PlanoLinha[]>;
  assinatura(escritorioId: string): Promise<AssinaturaLinha | null>;
  uso(escritorioId: string): Promise<{ cnpjs: number; pessoas: number }>;
  cobrancas(
    escritorioId: string,
    pagina: number,
    porPagina: number,
  ): Promise<{ itens: CobrancaLinha[]; total: number }>;
}

/** Escrita e leitura completa com a service_role. Toda chamada leva o escritório da sessão. */
export interface Assinaturas {
  carregar(escritorioId: string): Promise<AssinaturaCompleta | null>;
  guardar(escritorioId: string, campos: CamposDaAssinatura): Promise<void>;
  /** A cobrança mais antiga ainda não paga (pendente ou vencida). */
  cobrancaAberta(escritorioId: string): Promise<CobrancaLinha | null>;
  guardarCobranca(escritorioId: string, cobranca: NovaCobranca): Promise<void>;
}

export type EventoRecebido = { id: string; tipo: string; objetoId: string | null };
export interface EventosDoAsaas {
  /** `novo` é falso quando o `id` já foi recebido; `processado` diz se o worker já cuidou dele. */
  registrar(evento: EventoRecebido): Promise<{ novo: boolean; processado: boolean }>;
  enfileirar(eventoId: string): Promise<void>;
}

export type DependenciasDoPlano = {
  leitura: LeituraDoPlano;
  assinaturas: Assinaturas;
  eventos: EventosDoAsaas;
  /** Preguiçoso: só lê ASAAS_URL e ASAAS_API_KEY quando alguém assina, troca ou cancela. */
  asaas: () => PortaAsaas;
  /** ASAAS_WEBHOOK_TOKEN. */
  tokenDoWebhook: () => string;
};
