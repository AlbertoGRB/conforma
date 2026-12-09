import type { CodigoPlano, SituacaoConta } from "@conforma/dominio/plano";
import type { SituacaoDaCobranca } from "../../../web/adapters/asaas/cliente.ts";

export type AssinaturaDaConta = {
  escritorioId: string;
  plano: CodigoPlano;
  situacao: SituacaoConta;
  testeAte: Date;
  planoProximo: CodigoPlano | null;
  asaasClienteId: string | null;
  asaasAssinaturaId: string | null;
  proximoVencimento: string | null;
  canceladaEm: Date | null;
  apagarEm: Date | null;
};

export type CamposDaConta = Partial<
  Pick<AssinaturaDaConta, "plano" | "situacao" | "planoProximo" | "proximoVencimento">
>;

export type EventoGravado = {
  id: string;
  tipo: string;
  objetoId: string | null;
  processadoEm: Date | null;
};

export type CobrancaParaGravar = {
  asaasId: string;
  valorCentavos: number;
  vencimento: string;
  situacao: SituacaoDaCobranca;
  forma: string | null;
  linkFatura: string;
  pagaEm: string | null;
};

/** O banco com service_role: cada método diz de que escritório fala, porque o RLS não vale aqui. */
export interface RepositorioDeCobranca {
  evento(id: string): Promise<EventoGravado | null>;
  /** `erro` é um código curto (assinatura_desconhecida), nunca texto do Asaas. */
  marcarEventoProcessado(id: string, quando: Date, erro: string | null): Promise<void>;
  assinaturaPorAsaas(assinaturaId: string): Promise<AssinaturaDaConta | null>;
  guardarCobranca(escritorioId: string, cobranca: CobrancaParaGravar): Promise<void>;
  /** Vencimentos (AAAA-MM-DD) das cobranças pendentes ou vencidas. */
  vencimentosEmAberto(escritorioId: string): Promise<string[]>;
  guardarConta(escritorioId: string, campos: CamposDaConta): Promise<void>;
  contasEmDia(): Promise<AssinaturaDaConta[]>;
  contasCanceladas(): Promise<AssinaturaDaConta[]>;
  donos(escritorioId: string): Promise<string[]>;
  /** Nome da instância do WhatsApp do escritório na Evolution, se ele conectou algum número. */
  instanciaDoWhatsapp(escritorioId: string): Promise<string | null>;
  /** Apaga do Vault o segredo do webhook do WhatsApp (a tabela não tem FK para o Vault). */
  apagarSegredoDoWhatsapp(escritorioId: string): Promise<void>;
  /** Remove os arquivos do escritório nos baldes entrada, xml e marcas. */
  apagarArquivos(escritorioId: string): Promise<void>;
  /** Usuários que só pertencem a este escritório (não são membros de nenhum outro). */
  usuariosSoDesteEscritorio(escritorioId: string): Promise<string[]>;
  apagarUsuarios(ids: string[]): Promise<void>;
  apagarEscritorio(escritorioId: string): Promise<void>;
}
