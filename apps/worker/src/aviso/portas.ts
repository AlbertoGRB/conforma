/** O que o módulo do aviso precisa do banco. Os testes trocam tudo por falsos. */
import type { CanalMensagem } from "@conforma/dominio/mensagem";

export type ContextoDoEnvio = {
  avisoId: string;
  escritorioId: string;
  situacao: "pedido" | "enfileirado" | "falhou";
  mensagemId: string | null;
  /** Nulo se o contato foi apagado depois do pedido. */
  contatoId: string | null;
  canalPedido: CanalMensagem;
  assunto: string;
  texto: string | null;
};

export type AvisoParado = {
  avisoId: string;
  escritorioId: string;
  idRequisicao: string;
  criadoEm: Date;
};

export interface RepositorioDoAviso {
  contextoDoEnvio(avisoId: string): Promise<ContextoDoEnvio | null>;
  /** A mensagem já criada com a chave `aviso:{id}`, se houver. */
  mensagemDoAviso(avisoId: string): Promise<string | null>;
  ligar(avisoId: string, mensagemId: string): Promise<boolean>;
  marcarFalhou(avisoId: string, motivo: string): Promise<boolean>;
  semMensagem(limite: number): Promise<AvisoParado[]>;
}
