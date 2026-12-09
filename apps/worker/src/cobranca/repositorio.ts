import type { CodigoPlano } from "@conforma/dominio/plano";
import type { ClienteDoBanco } from "../base.ts";
import { ErroTemporario } from "../fila.ts";
import type { Database } from "../../../web/adapters/supabase/tipos-banco.ts";
import { criarArmazenamentoDoWorker } from "../entrada/armazenamento.ts";
import type { AssinaturaDaConta, RepositorioDeCobranca } from "./portas.ts";

type LinhaAssinatura = Database["public"]["Tables"]["assinatura"]["Row"];

const paraConta = (l: LinhaAssinatura): AssinaturaDaConta => ({
  escritorioId: l.escritorio_id,
  plano: l.plano as CodigoPlano,
  situacao: l.situacao,
  testeAte: new Date(l.teste_ate),
  planoProximo: l.plano_proximo as CodigoPlano | null,
  asaasClienteId: l.asaas_cliente_id,
  asaasAssinaturaId: l.asaas_assinatura_id,
  proximoVencimento: l.proximo_vencimento,
  canceladaEm: l.cancelada_em ? new Date(l.cancelada_em) : null,
  apagarEm: l.apagar_em ? new Date(l.apagar_em) : null,
});

/** Erro do banco é tratado como passageiro: a mensagem volta para a fila. Nada do erro vai para o log. */
function conferir<T>(resposta: { data: T; error: { code?: string } | null }): T {
  if (resposta.error) throw new ErroTemporario("banco indisponível", 30);
  return resposta.data;
}

export function criarRepositorioDeCobranca(banco: ClienteDoBanco): RepositorioDeCobranca {
  return {
    async evento(id) {
      const linha = conferir(
        await banco
          .from("evento_asaas")
          .select("id, tipo, objeto_id, processado_em")
          .eq("id", id)
          .maybeSingle(),
      );
      if (!linha) return null;
      return {
        id: linha.id,
        tipo: linha.tipo,
        objetoId: linha.objeto_id,
        processadoEm: linha.processado_em ? new Date(linha.processado_em) : null,
      };
    },

    async marcarEventoProcessado(id, quando, erro) {
      conferir(
        await banco
          .from("evento_asaas")
          .update({ processado_em: quando.toISOString(), erro })
          .eq("id", id),
      );
    },

    async assinaturaPorAsaas(assinaturaId) {
      const linha = conferir(
        await banco
          .from("assinatura")
          .select("*")
          .eq("asaas_assinatura_id", assinaturaId)
          .maybeSingle(),
      );
      return linha ? paraConta(linha) : null;
    },

    async guardarCobranca(escritorioId, c) {
      conferir(
        await banco.from("cobranca").upsert(
          {
            escritorio_id: escritorioId,
            asaas_id: c.asaasId,
            valor_centavos: c.valorCentavos,
            vencimento: c.vencimento,
            situacao: c.situacao,
            forma: c.forma,
            link_fatura: c.linkFatura,
            paga_em: c.pagaEm,
          },
          { onConflict: "asaas_id" },
        ),
      );
    },

    async vencimentosEmAberto(escritorioId) {
      const linhas =
        conferir(
          await banco
            .from("cobranca")
            .select("vencimento")
            .eq("escritorio_id", escritorioId)
            .in("situacao", ["pendente", "vencida"]),
        ) ?? [];
      return linhas.map((l) => l.vencimento);
    },

    async guardarConta(escritorioId, campos) {
      const mudanca: Database["public"]["Tables"]["assinatura"]["Update"] = {};
      if (campos.plano !== undefined) mudanca.plano = campos.plano;
      if (campos.situacao !== undefined) mudanca.situacao = campos.situacao;
      if (campos.planoProximo !== undefined) mudanca.plano_proximo = campos.planoProximo;
      if (campos.proximoVencimento !== undefined) {
        mudanca.proximo_vencimento = campos.proximoVencimento;
      }
      conferir(await banco.from("assinatura").update(mudanca).eq("escritorio_id", escritorioId));
    },

    async contasEmDia() {
      const linhas =
        conferir(await banco.from("assinatura").select("*").neq("situacao", "cancelada")) ?? [];
      return linhas.map(paraConta);
    },

    async contasCanceladas() {
      const linhas =
        conferir(
          await banco
            .from("assinatura")
            .select("*")
            .eq("situacao", "cancelada")
            .not("cancelada_em", "is", null),
        ) ?? [];
      return linhas.map(paraConta);
    },

    async donos(escritorioId) {
      const linhas =
        conferir(
          await banco
            .from("membro")
            .select("usuario_id")
            .eq("escritorio_id", escritorioId)
            .eq("papel", "dono"),
        ) ?? [];
      return linhas.map((l) => l.usuario_id);
    },

    async instanciaDoWhatsapp(escritorioId) {
      const linha = conferir(
        await banco
          .from("whatsapp_escritorio")
          .select("instancia")
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      return linha?.instancia ?? null;
    },

    async apagarSegredoDoWhatsapp(escritorioId) {
      conferir(await banco.rpc("whatsapp_apagar_segredo", { escritorio: escritorioId }));
    },

    async apagarArquivos(escritorioId) {
      const armazenamento = criarArmazenamentoDoWorker(banco);
      for (const balde of ["entrada", "xml", "marcas"] as const) {
        const arquivos = await armazenamento.listar(balde, escritorioId);
        await armazenamento.remover(
          balde,
          arquivos.map((a) => a.caminho),
        );
      }
    },

    async usuariosSoDesteEscritorio(escritorioId) {
      const deste =
        conferir(
          await banco.from("membro").select("usuario_id").eq("escritorio_id", escritorioId),
        ) ?? [];
      const ids = [...new Set(deste.map((l) => l.usuario_id))];
      if (ids.length === 0) return [];
      const emOutros =
        conferir(
          await banco
            .from("membro")
            .select("usuario_id")
            .in("usuario_id", ids)
            .neq("escritorio_id", escritorioId),
        ) ?? [];
      const compartilhados = new Set(emOutros.map((l) => l.usuario_id));
      return ids.filter((id) => !compartilhados.has(id));
    },

    async apagarUsuarios(ids) {
      for (const id of ids) {
        const { error } = await banco.auth.admin.deleteUser(id);
        // usuário que já não existe não é erro
        if (error && error.status !== 404)
          throw new ErroTemporario("autenticação indisponível", 30);
      }
    },

    async apagarEscritorio(escritorioId) {
      conferir(await banco.from("escritorio").delete().eq("id", escritorioId));
    },
  };
}
