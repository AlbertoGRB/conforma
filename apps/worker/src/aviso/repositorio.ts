/** O banco do aviso. O worker usa service_role: só as funções do banco, nunca a tabela direto. */
import type { ClienteDoBanco } from "../base.ts";
import type { AvisoParado, ContextoDoEnvio, RepositorioDoAviso } from "./portas.ts";

function conferir<T>(resposta: { data: T; error: { code?: string } | null }): T {
  // Só o código do erro vai adiante: a mensagem do banco pode trazer o valor de um campo.
  if (resposta.error) throw new Error(`consulta falhou (${resposta.error.code ?? "sem código"})`);
  return resposta.data;
}

export function criarRepositorioDoAviso(banco: ClienteDoBanco): RepositorioDoAviso {
  return {
    async contextoDoEnvio(avisoId) {
      const dados = conferir(await banco.rpc("contexto_do_envio_do_aviso", { p_aviso: avisoId }));
      return (dados as ContextoDoEnvio | null) ?? null;
    },
    async mensagemDoAviso(avisoId) {
      return conferir(await banco.rpc("mensagem_do_aviso", { p_aviso: avisoId })) ?? null;
    },
    async ligar(avisoId, mensagemId) {
      return (
        conferir(
          await banco.rpc("ligar_aviso_a_mensagem", { p_aviso: avisoId, p_mensagem: mensagemId }),
        ) === true
      );
    },
    async marcarFalhou(avisoId, motivo) {
      return (
        conferir(await banco.rpc("marcar_aviso_falhou", { p_aviso: avisoId, p_motivo: motivo })) ===
        true
      );
    },
    async semMensagem(limite) {
      const linhas = conferir(await banco.rpc("avisos_sem_mensagem", { p_limite: limite }));
      return (linhas ?? []).map((l): AvisoParado => ({
        avisoId: l.aviso_id,
        escritorioId: l.escritorio_id,
        idRequisicao: l.id_requisicao,
        criadoEm: new Date(l.criado_em),
      }));
    },
  };
}
