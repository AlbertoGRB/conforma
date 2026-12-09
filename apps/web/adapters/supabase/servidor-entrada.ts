import type { ServidorDeEntrada } from "@/server/entrada/portas";
import { clienteAdmin } from "./admin";
import { conferir } from "./erros-do-banco";

/**
 * service_role da entrada: rota pública, webhook do e-mail e fila. Cada função confere o escritório
 * por conta própria, porque aqui o RLS não vale.
 */
export function criarServidorDeEntrada(): ServidorDeEntrada {
  return {
    async enviarLote(loteId, escritorioId, idRequisicao) {
      const resposta = await clienteAdmin().rpc("lote_enviado", {
        p_lote: loteId,
        p_escritorio: escritorioId,
        p_id_requisicao: idRequisicao,
      });
      return conferir(resposta) === true;
    },

    async receberLote(lote) {
      const resposta = await clienteAdmin().rpc("receber_lote", {
        p_lote: lote.loteId,
        p_escritorio: lote.escritorioId,
        p_origem: lote.origem,
        // O gerador de tipos não marca argumento anulável; a função aceita null (lote do e-mail não tem link).
        p_link: lote.linkEnvioId as string,
        p_id_requisicao: lote.idRequisicao,
        ...(lote.idMensagemHash ? { p_id_mensagem_hash: lote.idMensagemHash } : {}),
        ...(lote.remetenteMascarado ? { p_remetente_mascarado: lote.remetenteMascarado } : {}),
      });
      return conferir(resposta) === true;
    },

    async emailJaRecebido(escritorioId, idMensagemHash) {
      const resposta = await clienteAdmin().rpc("email_ja_recebido", {
        p_escritorio: escritorioId,
        p_id_mensagem_hash: idMensagemHash,
      });
      return conferir(resposta) === true;
    },

    async escritorioPorApelido(apelido) {
      const linha = conferir(
        await clienteAdmin()
          .from("config_entrada")
          .select("escritorio_id, email_ligado")
          .eq("apelido", apelido)
          .maybeSingle(),
      );
      return linha ? { escritorioId: linha.escritorio_id, emailLigado: linha.email_ligado } : null;
    },

    async linkPorHash(tokenHash) {
      const linha = conferir(
        await clienteAdmin()
          .from("link_envio")
          .select(
            "id, escritorio_id, cliente_id, expira_em, revogado_em, escritorio:escritorio_id(nome, nome_fantasia, logo_caminho)",
          )
          .eq("token_hash", tokenHash)
          .maybeSingle(),
      );
      if (!linha?.escritorio) return null;
      return {
        id: linha.id,
        escritorioId: linha.escritorio_id,
        clienteId: linha.cliente_id,
        expiraEm: linha.expira_em,
        revogadoEm: linha.revogado_em,
        escritorioNome: linha.escritorio.nome_fantasia ?? linha.escritorio.nome,
        logoCaminho: linha.escritorio.logo_caminho,
      };
    },
  };
}
