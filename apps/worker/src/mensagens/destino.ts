import type { CanalMensagem, MensagemNova, TipoMensagem } from "@conforma/dominio/mensagem";
import type { RepositorioMensagens } from "./portas.ts";

export type DestinoResolvido = {
  contatoId: string | null;
  membroUsuarioId: string | null;
  telefone: string | null;
  email: string | null;
  canalPreferido: CanalMensagem | null;
  recebeAvisos: boolean;
};

/**
 * Quem recebe. Contato do cliente vem do cadastro (com a escolha de receber avisos), a equipe vem pelo
 * e-mail, e telefone avulso é o de teste ou o de quem escreveu para o número de avisos.
 * Devolve null quando o contato ou a pessoa já não existe.
 *
 * O resumo da manhã (013) é a exceção da equipe: só vale o que a própria pessoa ligou, o e-mail se
 * ela não o desligou e o número se ela o cadastrou e aceitou. Quem desligou os dois não recebe.
 */
export async function resolverDestino(
  repo: RepositorioMensagens,
  escritorioId: string,
  destino: MensagemNova["destino"],
  tipo?: TipoMensagem,
): Promise<DestinoResolvido | null> {
  if ("contatoId" in destino) {
    const contato = await repo.contato(escritorioId, destino.contatoId);
    if (!contato) return null;
    return { ...contato, contatoId: destino.contatoId, membroUsuarioId: null };
  }
  if ("membroUsuarioId" in destino && tipo === "resumo_manha") {
    const canais = await repo.canaisDoResumo(escritorioId, destino.membroUsuarioId);
    if (!canais) return null;
    return {
      contatoId: null,
      membroUsuarioId: destino.membroUsuarioId,
      telefone: canais.telefone,
      email: canais.email,
      canalPreferido: null,
      recebeAvisos: Boolean(canais.email || canais.telefone),
    };
  }
  if ("membroUsuarioId" in destino) {
    const email = await repo.emailDoMembro(escritorioId, destino.membroUsuarioId);
    if (!email) return null;
    return {
      contatoId: null,
      membroUsuarioId: destino.membroUsuarioId,
      telefone: null,
      email,
      canalPreferido: null,
      recebeAvisos: true,
    };
  }
  return {
    contatoId: null,
    membroUsuarioId: null,
    telefone: destino.telefoneTeste,
    email: null,
    canalPreferido: null,
    recebeAvisos: true,
  };
}
