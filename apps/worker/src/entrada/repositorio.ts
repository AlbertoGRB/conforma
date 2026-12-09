import type { ClienteDoBanco } from "../base.ts";
import { ErroTemporario } from "../fila.ts";
import type {
  ClienteDoPedido,
  LoteParaLer,
  RepositorioDeEntrada,
  RepositorioDeRotinas,
  ResumoDoLote,
} from "./portas.ts";

/** Erro do banco é passageiro: a mensagem volta para a fila. Nada do erro vai para o log. */
function conferir<T>(resposta: { data: T; error: { code?: string } | null }): T {
  if (resposta.error) throw new ErroTemporario("banco indisponível", 30);
  return resposta.data;
}

const PAGINA = 1000;
const lista = <T>(valor: T[] | null): T[] => valor ?? [];

/** O PostgREST devolve no máximo mil linhas por consulta: lê de mil em mil até acabar. */
async function lerTudo<T>(
  pagina: (
    de: number,
    ate: number,
  ) => PromiseLike<{ data: T[] | null; error: { code?: string } | null }>,
): Promise<T[]> {
  const linhas: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const bloco = conferir(await pagina(de, de + PAGINA - 1)) ?? [];
    linhas.push(...bloco);
    if (bloco.length < PAGINA) return linhas;
  }
}

const colunasDoResumo = (r: ResumoDoLote) => ({
  recebidos: r.recebidos,
  lidas: r.lidas,
  duplicadas: r.duplicadas,
  quarentena: r.quarentena,
  clientes_novos: r.clientesNovos,
  recebidas: r.recebidas,
});

export function criarRepositorioDeEntrada(banco: ClienteDoBanco): RepositorioDeEntrada {
  return {
    async lote(loteId): Promise<LoteParaLer | null> {
      const l = conferir(
        await banco
          .from("lote")
          .select("id, escritorio_id, origem, situacao, link_envio_id, liberacao_de")
          .eq("id", loteId)
          .maybeSingle(),
      );
      if (!l) return null;
      return {
        id: l.id,
        escritorioId: l.escritorio_id,
        origem: l.origem,
        situacao: l.situacao,
        linkEnvioId: l.link_envio_id,
        liberado: l.liberacao_de !== null,
      };
    },

    async iniciar(loteId) {
      conferir(await banco.from("lote").update({ situacao: "lendo", erro: null }).eq("id", loteId));
    },

    async limparQuarentenaAberta(loteId) {
      conferir(
        await banco.from("quarentena").delete().eq("lote_id", loteId).is("resolvido_em", null),
      );
    },

    async clienteDoLink(linkId) {
      const l = conferir(
        await banco.from("link_envio").select("cliente_id").eq("id", linkId).maybeSingle(),
      );
      return l?.cliente_id ?? null;
    },

    async carteira(escritorioId) {
      const linhas = await lerTudo((de, ate) =>
        banco
          .from("cliente")
          .select("id, cnpj")
          .eq("escritorio_id", escritorioId)
          .order("id")
          .range(de, ate),
      );
      return new Map(linhas.map((l) => [l.cnpj, l.id]));
    },

    async cadastrarCliente(escritorioId, d) {
      const [linha] = lista(
        conferir(
          await banco.rpc("cadastrar_cliente_do_xml", {
            p_escritorio: escritorioId,
            p_cnpj: d.cnpj,
            p_razao_social: d.razaoSocial,
            ...(d.uf ? { p_uf: d.uf } : {}),
            ...(d.municipioIbge ? { p_municipio_ibge: d.municipioIbge } : {}),
            ...(d.simples === null ? {} : { p_regime: d.simples ? "simples" : "regular" }),
          }),
        ),
      );
      if (!linha) throw new ErroTemporario("banco indisponível", 30);
      return { clienteId: linha.cliente_id, criado: linha.criado };
    },

    async gravarNota(n) {
      const [linha] = lista(
        conferir(
          await banco.rpc("gravar_nota", {
            p_escritorio: n.escritorioId,
            p_cliente: n.clienteId,
            p_lote: n.loteId,
            p_chave: n.chave,
            p_modelo: n.modelo,
            p_numero: n.numero,
            // O gerador de tipos não marca argumento anulável; a função aceita null (NFS-e não tem série).
            p_serie: n.serie as string,
            p_emitida_em: n.emitidaEm,
            p_competencia: n.competencia,
            p_situacao: n.situacao,
            p_assinatura: n.assinatura,
            p_valor_total: n.valorTotal,
            p_caminho_xml: n.caminhoXml,
            p_lida: n.lida as never,
            p_versao_leitor: n.versaoLeitor,
            p_id_requisicao: n.idRequisicao,
          }),
        ),
      );
      if (!linha) throw new ErroTemporario("banco indisponível", 30);
      return { notaId: linha.nota_id, criada: linha.criada };
    },

    async registrarCancelamento(escritorioId, chave) {
      conferir(
        await banco.rpc("registrar_cancelamento", { p_escritorio: escritorioId, p_chave: chave }),
      );
    },

    async registrarQuarentena(q) {
      conferir(
        await banco.from("quarentena").insert({
          escritorio_id: q.escritorioId,
          lote_id: q.loteId,
          origem: q.origem,
          motivo: q.motivo,
          nome_arquivo: q.nomeArquivo,
          chave: q.chave,
          cnpj_emitente: q.cnpjEmitente,
          caminho: q.caminho,
        }),
      );
    },

    async atualizarProgresso(loteId, resumo) {
      conferir(await banco.from("lote").update(colunasDoResumo(resumo)).eq("id", loteId));
    },

    async concluir(loteId, resumo, quando) {
      conferir(
        await banco
          .from("lote")
          .update({
            ...colunasDoResumo(resumo),
            situacao: "concluido",
            concluido_em: quando.toISOString(),
          })
          .eq("id", loteId),
      );
    },

    async falhar(loteId, motivo, resumo, quando) {
      conferir(
        await banco
          .from("lote")
          .update({
            ...colunasDoResumo(resumo),
            situacao: "falhou",
            erro: motivo,
            concluido_em: quando.toISOString(),
          })
          .eq("id", loteId),
      );
    },

    async registrarAssinaturas(escritorioId, itens) {
      conferir(
        await banco.rpc("registrar_assinaturas", {
          p_escritorio: escritorioId,
          p_notas: itens.map((i) => i.notaId),
          p_valores: itens.map((i) => i.assinatura),
        }),
      );
    },
  };
}

export function criarRepositorioDeRotinas(banco: ClienteDoBanco): RepositorioDeRotinas {
  return {
    async xmlsVencidos(limite) {
      const linhas = lista(conferir(await banco.rpc("xmls_vencidos", { p_limite: limite })));
      return linhas.map((l) => ({
        notaId: l.nota_id,
        escritorioId: l.escritorio_id,
        caminho: l.caminho_xml,
      }));
    },

    async marcarXmlsApagados(notaIds) {
      conferir(await banco.rpc("marcar_xmls_apagados", { p_notas: notaIds }));
    },

    async quarentenasVencidas(limite) {
      const linhas = lista(conferir(await banco.rpc("quarentenas_vencidas", { p_limite: limite })));
      return linhas.map((l) => ({
        id: l.quarentena_id,
        escritorioId: l.escritorio_id,
        caminho: l.caminho,
      }));
    },

    async apagarQuarentenas(ids) {
      conferir(await banco.rpc("apagar_quarentenas", { p_itens: ids }));
    },

    async escritoriosDoPedido(diaDoMes) {
      const configs = lista(
        conferir(
          await banco
            .from("config_entrada")
            .select("escritorio_id")
            .eq("pedido_ligado", true)
            .eq("dia_pedido", diaDoMes),
        ),
      );
      const ids = configs.map((c) => c.escritorio_id);
      if (ids.length === 0) return [];
      const escritorios = lista(
        conferir(await banco.from("escritorio").select("id, nome").in("id", ids)),
      );
      const saida: { escritorioId: string; nome: string }[] = [];
      for (const e of escritorios) {
        // conta suspensa ou cancelada não envia nada (spec 008)
        const situacao = conferir(await banco.rpc("situacao_da_conta", { escritorio: e.id }));
        if (situacao === "suspensa" || situacao === "cancelada") continue;
        saida.push({ escritorioId: e.id, nome: e.nome });
      }
      return saida;
    },

    async clientesSemNota(escritorioId, competencia): Promise<ClienteDoPedido[]> {
      const clientes = await lerTudo((de, ate) =>
        banco
          .from("cliente")
          .select("id")
          .eq("escritorio_id", escritorioId)
          .eq("situacao", "ativo")
          .order("id")
          .range(de, ate),
      );
      const comNota = new Set(
        (
          await lerTudo((de, ate) =>
            banco
              .from("nota")
              .select("id, cliente_id")
              .eq("escritorio_id", escritorioId)
              .eq("competencia", competencia)
              .order("id")
              .range(de, ate),
          )
        ).map((n) => n.cliente_id),
      );
      const contatos = await lerTudo((de, ate) =>
        banco
          .from("contato_cliente")
          .select("id, cliente_id")
          .eq("escritorio_id", escritorioId)
          .eq("recebe_avisos", true)
          .not("email", "is", null)
          .order("id")
          .range(de, ate),
      );
      const porCliente = new Map<string, { contatoId: string }[]>();
      for (const c of contatos) {
        porCliente.set(c.cliente_id, [
          ...(porCliente.get(c.cliente_id) ?? []),
          { contatoId: c.id },
        ]);
      }
      return clientes
        .filter((c) => !comNota.has(c.id))
        .map((c) => ({ clienteId: c.id, contatos: porCliente.get(c.id) ?? [] }));
    },

    async criarLink(l) {
      conferir(
        await banco.from("link_envio").insert({
          escritorio_id: l.escritorioId,
          cliente_id: l.clienteId,
          token_hash: l.tokenHash,
          expira_em: l.expiraEm.toISOString(),
        }),
      );
    },
  };
}
