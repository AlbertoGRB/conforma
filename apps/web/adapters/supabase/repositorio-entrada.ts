import type {
  ConfigLinha,
  LinkLinha,
  LoteLinha,
  QuarentenaLinha,
  RepositorioDeEntrada,
} from "@/server/entrada/portas";
import type { MotivoQuarentena } from "@/shared/contratos/v1-entrada";
import { conferir, conferirExistente } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

const COLUNAS_DO_LOTE =
  "id, origem, situacao, recebidos, lidas, duplicadas, quarentena, clientes_novos, recebidas, erro, criado_em, concluido_em" as const;
// O token_hash não é legível pela sessão da pessoa: a lista de colunas nunca é `*`.
const COLUNAS_DO_LINK = "id, cliente_id, expira_em, revogado_em, criado_em" as const;

type LinhaLote = Pick<
  Database["public"]["Tables"]["lote"]["Row"],
  | "id"
  | "origem"
  | "situacao"
  | "recebidos"
  | "lidas"
  | "duplicadas"
  | "quarentena"
  | "clientes_novos"
  | "recebidas"
  | "erro"
  | "criado_em"
  | "concluido_em"
>;
type LinhaQuarentena = Database["public"]["Tables"]["quarentena"]["Row"];
type LinhaConfig = Database["public"]["Tables"]["config_entrada"]["Row"];
type LinhaLink = Pick<
  Database["public"]["Tables"]["link_envio"]["Row"],
  "id" | "cliente_id" | "expira_em" | "revogado_em" | "criado_em"
>;

const paraLote = (l: LinhaLote): LoteLinha => ({
  id: l.id,
  origem: l.origem,
  situacao: l.situacao,
  recebidos: l.recebidos,
  lidas: l.lidas,
  duplicadas: l.duplicadas,
  quarentena: l.quarentena,
  clientesNovos: l.clientes_novos,
  recebidas: l.recebidas,
  erro: l.erro,
  criadoEm: l.criado_em,
  concluidoEm: l.concluido_em,
});

const paraQuarentena = (l: LinhaQuarentena): QuarentenaLinha => ({
  id: l.id,
  loteId: l.lote_id,
  origem: l.origem,
  motivo: l.motivo,
  nomeArquivo: l.nome_arquivo,
  chave: l.chave,
  cnpjEmitente: l.cnpj_emitente,
  caminho: l.caminho,
  recebidoEm: l.recebido_em,
  resolvidoEm: l.resolvido_em,
});

const paraConfig = (l: LinhaConfig): ConfigLinha => ({
  apelido: l.apelido,
  emailLigado: l.email_ligado,
  // o banco só aceita 30, 60 ou 90 (check)
  retencaoDias: l.retencao_dias as ConfigLinha["retencaoDias"],
  diaPedido: l.dia_pedido,
  pedidoLigado: l.pedido_ligado,
});

const paraLink = (l: LinhaLink): LinkLinha => ({
  id: l.id,
  clienteId: l.cliente_id,
  expiraEm: l.expira_em,
  revogadoEm: l.revogado_em,
  criadoEm: l.criado_em,
});

export function criarRepositorioDeEntrada(): RepositorioDeEntrada {
  return {
    async abrirLote(escritorioId, usuarioId) {
      const banco = await clienteDoServidor();
      const linha = conferirExistente(
        await banco
          .from("lote")
          .insert({ escritorio_id: escritorioId, origem: "upload", criado_por: usuarioId })
          .select(COLUNAS_DO_LOTE)
          .single(),
      );
      return paraLote(linha);
    },

    async listarLotes(escritorioId, pagina, porPagina) {
      const banco = await clienteDoServidor();
      const inicio = (pagina - 1) * porPagina;
      const resposta = await banco
        .from("lote")
        .select(COLUNAS_DO_LOTE, { count: "exact" })
        .eq("escritorio_id", escritorioId)
        .order("criado_em", { ascending: false })
        .range(inicio, inicio + porPagina - 1);
      const linhas = conferir(resposta) ?? [];
      return { itens: linhas.map(paraLote), total: resposta.count ?? linhas.length };
    },

    async obterLote(escritorioId, id) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("lote")
          .select(COLUNAS_DO_LOTE)
          .eq("escritorio_id", escritorioId)
          .eq("id", id)
          .maybeSingle(),
      );
      return linha ? paraLote(linha) : null;
    },

    async motivosDaQuarentena(_escritorioId, loteIds) {
      const mapa = new Map<string, Partial<Record<MotivoQuarentena, number>>>();
      if (loteIds.length === 0) return mapa;
      const banco = await clienteDoServidor();
      const linhas = conferir(await banco.rpc("quarentena_por_motivo", { p_lotes: loteIds })) ?? [];
      for (const l of linhas) {
        mapa.set(l.lote_id, { ...mapa.get(l.lote_id), [l.motivo]: l.total });
      }
      return mapa;
    },

    async listarQuarentena(escritorioId, filtros) {
      const banco = await clienteDoServidor();
      let consulta = banco
        .from("quarentena")
        .select("*", { count: "exact" })
        .eq("escritorio_id", escritorioId)
        .is("resolvido_em", null);
      if (filtros.motivo) consulta = consulta.eq("motivo", filtros.motivo);
      const inicio = (filtros.pagina - 1) * filtros.porPagina;
      const resposta = await consulta
        .order("recebido_em", { ascending: false })
        .range(inicio, inicio + filtros.porPagina - 1);
      const linhas = conferir(resposta) ?? [];
      return { itens: linhas.map(paraQuarentena), total: resposta.count ?? linhas.length };
    },

    async obterQuarentena(escritorioId, id) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("quarentena")
          .select("*")
          .eq("escritorio_id", escritorioId)
          .eq("id", id)
          .maybeSingle(),
      );
      return linha ? paraQuarentena(linha) : null;
    },

    async descartarQuarentena(escritorioId, id, usuarioId, quando) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("quarentena")
            .update({
              resolvido_em: quando.toISOString(),
              resolvido_por: usuarioId,
              resolucao: "descartada",
            })
            .eq("escritorio_id", escritorioId)
            .eq("id", id)
            .is("resolvido_em", null)
            .select("id"),
        ) ?? [];
      return linhas.length > 0;
    },

    async liberarQuarentena(id, novoLoteId, idRequisicao) {
      const banco = await clienteDoServidor();
      const loteId = conferir(
        await banco.rpc("liberar_quarentena", {
          p_item: id,
          p_novo_lote: novoLoteId,
          p_id_requisicao: idRequisicao,
        }),
      );
      return loteId ?? null;
    },

    async obterConfig(escritorioId) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("config_entrada")
          .select("*")
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      return linha ? paraConfig(linha) : null;
    },

    async atualizarConfig(escritorioId, campos) {
      const banco = await clienteDoServidor();
      const mudanca: Database["public"]["Tables"]["config_entrada"]["Update"] = {};
      if (campos.emailLigado !== undefined) mudanca.email_ligado = campos.emailLigado;
      if (campos.retencaoDias !== undefined) mudanca.retencao_dias = campos.retencaoDias;
      if (campos.diaPedido !== undefined) mudanca.dia_pedido = campos.diaPedido;
      if (campos.pedidoLigado !== undefined) mudanca.pedido_ligado = campos.pedidoLigado;
      const linha = conferir(
        await banco
          .from("config_entrada")
          .update(mudanca)
          .eq("escritorio_id", escritorioId)
          .select("*")
          .maybeSingle(),
      );
      return linha ? paraConfig(linha) : null;
    },

    async trocarApelido(escritorioId, base) {
      const banco = await clienteDoServidor();
      return conferirExistente(
        await banco.rpc("trocar_apelido_entrada", {
          p_escritorio: escritorioId,
          ...(base ? { p_base: base } : {}),
        }),
      );
    },

    async notasDoMesPeloEmail(escritorioId, desde) {
      const banco = await clienteDoServidor();
      const resposta = await banco
        .from("nota")
        .select("id, lote!inner(origem)", { count: "exact", head: true })
        .eq("escritorio_id", escritorioId)
        .eq("lote.origem", "email")
        .gte("criado_em", desde.toISOString());
      conferir(resposta);
      return resposta.count ?? 0;
    },

    async linksDoCliente(escritorioId, clienteId) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("link_envio")
            .select(COLUNAS_DO_LINK)
            .eq("escritorio_id", escritorioId)
            .eq("cliente_id", clienteId)
            .order("criado_em", { ascending: false })
            .limit(100),
        ) ?? [];
      return linhas.map(paraLink);
    },

    async criarLink(entrada) {
      const banco = await clienteDoServidor();
      const linha = conferirExistente(
        await banco
          .from("link_envio")
          .insert({
            escritorio_id: entrada.escritorioId,
            cliente_id: entrada.clienteId,
            token_hash: entrada.tokenHash,
            expira_em: entrada.expiraEm.toISOString(),
            criado_por: entrada.criadoPor,
          })
          .select(COLUNAS_DO_LINK)
          .single(),
      );
      return paraLink(linha);
    },

    async revogarLink(escritorioId, id, quando) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("link_envio")
            .update({ revogado_em: quando.toISOString() })
            .eq("escritorio_id", escritorioId)
            .eq("id", id)
            .select("id"),
        ) ?? [];
      return linhas.length > 0;
    },

    async caminhoDoXml(notaId) {
      const banco = await clienteDoServidor();
      return conferir(await banco.rpc("baixar_xml_da_nota", { p_nota: notaId })) ?? null;
    },
  };
}
