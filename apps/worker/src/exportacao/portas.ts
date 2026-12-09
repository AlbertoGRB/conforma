import type { Readable } from "node:stream";
import type {
  AvisoExportado,
  ClienteExportado,
  NotaExportada,
  PendenciaExportada,
} from "@conforma/dominio/exportacao";

/** Toda página traz o `id` da última linha: é o cursor da próxima. Nenhuma linha leva dado fora da planilha. */
export type ClienteDaPagina = { id: string } & ClienteExportado;
export type NotaDaPagina = { id: string; clienteId: string } & Omit<NotaExportada, "cnpjCliente">;
export type PendenciaDaPagina = { id: string; clienteId: string } & Omit<
  PendenciaExportada,
  "cnpjCliente"
>;
export type AvisoDaPagina = { id: string; clienteId: string } & Omit<AvisoExportado, "cnpjCliente">;

export type PedidoDeExportacao = { exportacaoId: string; escritorioId: string };

export const MOTIVOS_DE_FALHA = ["erro_ao_montar", "armazenamento", "tempo_esgotado"] as const;
export type MotivoDeFalha = (typeof MOTIVOS_DE_FALHA)[number];

export interface RepositorioDaExportacao {
  paraGerar(limite: number): Promise<PedidoDeExportacao[]>;
  /** Trava: só quem consegue mudar o pedido para `gerando` gera. */
  iniciar(exportacaoId: string): Promise<boolean>;
  /** Falha passageira: o pedido volta para `na_fila`. */
  devolver(exportacaoId: string): Promise<void>;
  concluir(exportacaoId: string, tamanhoBytes: number): Promise<boolean>;
  falhar(exportacaoId: string, motivo: MotivoDeFalha): Promise<void>;

  /** Cada leitura filtra por `escritorioId`; `depoisDe` é o `id` da última linha da página anterior. */
  clientes(
    escritorioId: string,
    depoisDe: string | null,
    limite: number,
  ): Promise<ClienteDaPagina[]>;
  notas(escritorioId: string, depoisDe: string | null, limite: number): Promise<NotaDaPagina[]>;
  pendencias(
    escritorioId: string,
    depoisDe: string | null,
    limite: number,
  ): Promise<PendenciaDaPagina[]>;
  avisos(escritorioId: string, depoisDe: string | null, limite: number): Promise<AvisoDaPagina[]>;
  /** Só para o cliente que a página de clientes ainda não trouxe (cliente novo durante a geração). */
  cnpjsDosClientes(escritorioId: string, ids: string[]): Promise<Map<string, string>>;

  /** ZIP vencido: o worker apaga do Storage e só depois chama `marcarExpiradas`. */
  vencidas(limite: number): Promise<{ exportacaoId: string; caminho: string }[]>;
  marcarExpiradas(exportacaoIds: string[]): Promise<void>;
  orfas(limite: number): Promise<string[]>;
}

export interface ArmazenamentoDaExportacao {
  /** `upsert`: repetir a gravação no mesmo caminho é inofensivo. Falha de rede ou do Storage lança. */
  gravar(caminho: string, fluxo: Readable): Promise<void>;
  apagar(caminhos: string[]): Promise<void>;
}
