/** O banco do resumo da manhã. O worker usa service_role: só as funções do banco, nunca a tabela direto. */
import type { Database } from "../../../web/adapters/supabase/tipos-banco.ts";
import type { ClienteDoBanco } from "../base.ts";
import type { FatosDoResumo, PapelDoResumo } from "@conforma/dominio/resumo";
import type { RepositorioDoResumo } from "./portas.ts";

type Funcoes = Database["public"]["Functions"];
/** O gerador de tipos não marca argumento nulo; a função SQL aceita `null` nestes campos. */
type ComNulos<T, K extends keyof T> = Omit<T, K> & { [C in K]: T[C] | null };

function conferir<T>(resposta: { data: T; error: { code?: string } | null }): T {
  // Só o código do erro vai adiante: a mensagem do banco pode trazer o valor de um campo.
  if (resposta.error) throw new Error(`consulta falhou (${resposta.error.code ?? "sem código"})`);
  return resposta.data;
}

export function criarRepositorioDoResumo(banco: ClienteDoBanco): RepositorioDoResumo {
  return {
    async destinatarios(dia) {
      const linhas = conferir(await banco.rpc("destinatarios_do_resumo", { p_dia: dia }));
      return (linhas ?? []).map((l) => ({
        escritorioId: l.escritorio_id,
        usuarioId: l.usuario_id,
        papel: l.papel as PapelDoResumo,
        emailLigado: l.email_ligado,
        whatsappLigado: l.whatsapp_ligado,
        resumoGravado: l.resumo_id ? { id: l.resumo_id, texto: l.texto } : null,
      }));
    },
    async fatos(escritorioId, usuarioId, dia) {
      const dados = conferir(
        await banco.rpc("montar_resumo_da_pessoa", {
          p_escritorio: escritorioId,
          p_usuario: usuarioId,
          p_dia: dia,
        }),
      );
      return (dados as FatosDoResumo | null) ?? null;
    },
    async gravar(r) {
      const args: ComNulos<Funcoes["gravar_resumo_do_dia"]["Args"], "p_modelo" | "p_motivo"> = {
        p_escritorio: r.escritorioId,
        p_usuario: r.usuarioId,
        p_dia: r.dia,
        p_texto: r.texto,
        p_origem: r.origem,
        p_modelo: r.modelo,
        p_motivo: r.motivo,
      };
      const id = conferir(
        await banco.rpc("gravar_resumo_do_dia", args as Funcoes["gravar_resumo_do_dia"]["Args"]),
      );
      if (!id) throw new Error("consulta falhou (sem resumo)");
      return id;
    },
    async ligarAMensagem(resumoId, mensagemId) {
      return (
        conferir(
          await banco.rpc("ligar_resumo_a_mensagem", {
            p_resumo: resumoId,
            p_mensagem: mensagemId,
          }),
        ) === true
      );
    },
    async criarDescadastro(escritorioId, usuarioId, tokenHash, validadeDias) {
      return (
        conferir(
          await banco.rpc("criar_descadastro_do_resumo", {
            p_escritorio: escritorioId,
            p_usuario: usuarioId,
            p_token_hash: tokenHash,
            p_validade_dias: validadeDias,
          }),
        ) === true
      );
    },
    async apagarAntigos(dias) {
      return conferir(await banco.rpc("apagar_resumos_antigos", { p_dias: dias })) ?? 0;
    },
  };
}
