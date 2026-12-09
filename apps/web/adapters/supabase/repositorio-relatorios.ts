import type { Json } from "./tipos-banco";
import {
  RecusaDoBanco,
  type LinhaDoRelatorio,
  type RepositorioDeRelatorios,
  type SituacaoDoRelatorio,
} from "@/server/relatorio/portas";
import { conferir } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";

const COLUNAS =
  "id, cliente_id, competencia, linguagem, secoes, situacao, motivo_falha, recado_origem, recado, tamanho_bytes, paginas, criado_em, gerado_em";

type Bruta = {
  id: string;
  cliente_id: string;
  competencia: string;
  linguagem: string;
  secoes: string[];
  situacao: string;
  motivo_falha: string | null;
  recado_origem: string | null;
  recado: string | null;
  tamanho_bytes: number | null;
  paginas: number | null;
  criado_em: string;
  gerado_em: string | null;
};

function paraLinha(b: Bruta): LinhaDoRelatorio {
  return {
    id: b.id,
    clienteId: b.cliente_id,
    competencia: b.competencia.slice(0, 7),
    linguagem: b.linguagem as LinhaDoRelatorio["linguagem"],
    secoes: b.secoes as LinhaDoRelatorio["secoes"],
    situacao: b.situacao as SituacaoDoRelatorio,
    motivoFalha: b.motivo_falha,
    recadoOrigem: b.recado_origem as LinhaDoRelatorio["recadoOrigem"],
    recado: b.recado,
    tamanhoBytes: b.tamanho_bytes,
    paginas: b.paginas,
    criadoEm: b.criado_em,
    geradoEm: b.gerado_em,
  };
}

type Resposta<T> = { data: T; error: { code?: string; message?: string } | null };

/** As funções do banco recusam por regra com `P0001` e um código fixo na mensagem (nunca dado). */
function conferirDoRelatorio<T>(resposta: Resposta<T>): T {
  if (resposta.error?.code === "P0001") {
    throw new RecusaDoBanco(resposta.error.message ?? "situacao_invalida");
  }
  return conferir(resposta);
}

/** Sempre com a sessão da pessoa: a RLS e as funções conferem o papel. */
export function criarRepositorioDeRelatorios(): RepositorioDeRelatorios {
  return {
    async existente(clienteId, competencia, linguagem) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("relatorio")
          .select("id")
          .eq("cliente_id", clienteId)
          .eq("competencia", `${competencia}-01`)
          .eq("linguagem", linguagem)
          .in("situacao", ["rascunho", "na_fila", "gerando"])
          .maybeSingle(),
      );
      return linha?.id ?? null;
    },

    async criar(n) {
      const banco = await clienteDoServidor();
      const linhas = conferirDoRelatorio(
        await banco.rpc("criar_rascunho_do_relatorio", {
          p_cliente: n.clienteId,
          p_competencia: `${n.competencia}-01`,
          p_linguagem: n.linguagem,
          p_secoes: n.secoes,
          p_dados: n.dados as unknown as Json,
          p_recado: n.recado ?? "",
          p_recado_origem: n.recadoOrigem ?? "reserva",
          p_versao_regras: n.versaoRegras,
        }),
      );
      return (linhas ?? [])[0] ?? null;
    },

    async editarRecado(id, recado) {
      const banco = await clienteDoServidor();
      const feito = conferirDoRelatorio(
        await banco.rpc("editar_recado_do_relatorio", { p_relatorio: id, p_recado: recado }),
      );
      return feito === true;
    },

    async pedirGeracao(id, idRequisicao) {
      const banco = await clienteDoServidor();
      return conferirDoRelatorio(
        await banco.rpc("pedir_geracao_do_relatorio", {
          p_relatorio: id,
          p_id_requisicao: idRequisicao,
        }),
      );
    },

    async detalhe(id) {
      const banco = await clienteDoServidor();
      const bruto = conferirDoRelatorio(
        await banco.rpc("detalhe_do_relatorio", { p_relatorio: id }),
      );
      if (!bruto) return null;
      const linha = bruto as unknown as Bruta & { dados: unknown };
      return { linha: paraLinha(linha), dados: linha.dados };
    },

    async caminhoParaBaixar(id) {
      const banco = await clienteDoServidor();
      return conferirDoRelatorio(await banco.rpc("caminho_do_relatorio", { p_relatorio: id }));
    },

    async apagar(id) {
      const banco = await clienteDoServidor();
      return conferirDoRelatorio(await banco.rpc("apagar_relatorio", { p_relatorio: id }));
    },

    async listar(f) {
      const banco = await clienteDoServidor();
      let consulta = banco
        .from("relatorio")
        .select(COLUNAS, { count: "exact" })
        .is("apagado_em", null)
        .order("criado_em", { ascending: false });
      if (f.clienteId) consulta = consulta.eq("cliente_id", f.clienteId);
      if (f.competencia) consulta = consulta.eq("competencia", `${f.competencia}-01`);
      if (f.situacao) consulta = consulta.eq("situacao", f.situacao);
      const inicio = (f.pagina - 1) * f.porPagina;
      const resposta = await consulta.range(inicio, inicio + f.porPagina - 1);
      const itens = conferir(resposta) as unknown as Bruta[];
      return { itens: itens.map(paraLinha), total: resposta.count ?? itens.length };
    },
  };
}
