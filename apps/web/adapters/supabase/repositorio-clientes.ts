import type {
  ClienteLinha,
  ContatoLinha,
  RepositorioClientes,
  RepositorioContatos,
} from "@/server/portas";
import { conferir, conferirExistente } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

type LinhaCliente = Database["public"]["Tables"]["cliente"]["Row"];
type LinhaContato = Database["public"]["Tables"]["contato_cliente"]["Row"];

const paraCliente = (l: LinhaCliente): ClienteLinha => ({
  id: l.id,
  cnpj: l.cnpj,
  razaoSocial: l.razao_social,
  nomeFantasia: l.nome_fantasia,
  regime: l.regime,
  enquadramento: l.enquadramento,
  uf: l.uf,
  municipioIbge: l.municipio_ibge,
  situacaoCadastral: l.situacao_cadastral,
  situacao: l.situacao,
  responsavelId: l.responsavel_id,
  origem: l.origem,
  criadoEm: l.criado_em,
  atualizadoEm: l.atualizado_em,
});

const paraContato = (l: LinhaContato): ContatoLinha => ({
  id: l.id,
  clienteId: l.cliente_id,
  nome: l.nome,
  cargo: l.cargo,
  telefone: l.telefone,
  email: l.email,
  canalPreferido: l.canal_preferido,
  recebeAvisos: l.recebe_avisos,
});

/** A busca entra num filtro `or()` do PostgREST: vírgula, parêntese e curinga quebrariam a expressão. */
function termoSeguro(q: string): string {
  return q
    .replace(/[,()%*_\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function criarRepositorioClientes(): RepositorioClientes {
  return {
    async listar(escritorioId, filtros) {
      const banco = await clienteDoServidor();
      let consulta = banco
        .from("cliente")
        .select("*", { count: "exact" })
        .eq("escritorio_id", escritorioId);
      if (filtros.situacao) consulta = consulta.eq("situacao", filtros.situacao);
      if (filtros.regime) consulta = consulta.eq("regime", filtros.regime);
      if (filtros.enquadramento) consulta = consulta.eq("enquadramento", filtros.enquadramento);
      if (filtros.responsavel) consulta = consulta.eq("responsavel_id", filtros.responsavel);
      const termo = filtros.q ? termoSeguro(filtros.q) : "";
      if (termo) {
        const condicoes = [`razao_social.ilike.%${termo}%`, `nome_fantasia.ilike.%${termo}%`];
        const codigo = termo.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
        if (codigo.length >= 3) condicoes.push(`cnpj.ilike.%${codigo}%`);
        consulta = consulta.or(condicoes.join(","));
      }
      const inicio = (filtros.pagina - 1) * filtros.porPagina;
      const resposta = await consulta
        .order("razao_social", { ascending: true })
        .range(inicio, inicio + filtros.porPagina - 1);
      const linhas = conferir(resposta) ?? [];
      return { itens: linhas.map(paraCliente), total: resposta.count ?? linhas.length };
    },

    async obter(escritorioId, id) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("cliente")
          .select("*")
          .eq("escritorio_id", escritorioId)
          .eq("id", id)
          .maybeSingle(),
      );
      return linha ? paraCliente(linha) : null;
    },

    async criar(escritorioId, dados) {
      const banco = await clienteDoServidor();
      const linha = conferirExistente(
        await banco
          .from("cliente")
          .insert({
            escritorio_id: escritorioId,
            cnpj: dados.cnpj,
            razao_social: dados.razaoSocial,
            nome_fantasia: dados.nomeFantasia,
            regime: dados.regime,
            enquadramento: dados.enquadramento,
            uf: dados.uf,
            municipio_ibge: dados.municipioIbge,
            situacao_cadastral: dados.situacaoCadastral,
            responsavel_id: dados.responsavelId,
            origem: dados.origem,
          })
          .select("*")
          .single(),
      );
      return paraCliente(linha);
    },

    async atualizar(escritorioId, id, campos) {
      const banco = await clienteDoServidor();
      const mudanca: Database["public"]["Tables"]["cliente"]["Update"] = {};
      if (campos.razaoSocial !== undefined) mudanca.razao_social = campos.razaoSocial;
      if (campos.nomeFantasia !== undefined) mudanca.nome_fantasia = campos.nomeFantasia;
      if (campos.regime !== undefined) mudanca.regime = campos.regime;
      if (campos.enquadramento !== undefined) mudanca.enquadramento = campos.enquadramento;
      if (campos.uf !== undefined) mudanca.uf = campos.uf;
      if (campos.municipioIbge !== undefined) mudanca.municipio_ibge = campos.municipioIbge;
      if (campos.situacaoCadastral !== undefined) {
        mudanca.situacao_cadastral = campos.situacaoCadastral;
      }
      if (campos.responsavelId !== undefined) mudanca.responsavel_id = campos.responsavelId;
      if (campos.situacao !== undefined) mudanca.situacao = campos.situacao;
      const linha = conferir(
        await banco
          .from("cliente")
          .update(mudanca)
          .eq("escritorio_id", escritorioId)
          .eq("id", id)
          .select("*")
          .maybeSingle(),
      );
      return linha ? paraCliente(linha) : null;
    },

    async excluir(escritorioId, id) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("cliente")
            .delete()
            .eq("escritorio_id", escritorioId)
            .eq("id", id)
            .select("id"),
        ) ?? [];
      return linhas.length > 0;
    },

    async nomesDosMembros(escritorioId, ids) {
      if (ids.length === 0) return new Map();
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("membro")
            .select("usuario_id, nome_exibicao")
            .eq("escritorio_id", escritorioId)
            .in("usuario_id", ids),
        ) ?? [];
      return new Map(linhas.map((l) => [l.usuario_id, l.nome_exibicao]));
    },
  };
}

export function criarRepositorioContatos(): RepositorioContatos {
  return {
    async listar(escritorioId, clienteId) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("contato_cliente")
            .select("*")
            .eq("escritorio_id", escritorioId)
            .eq("cliente_id", clienteId)
            .order("criado_em", { ascending: true }),
        ) ?? [];
      return linhas.map(paraContato);
    },

    async criar(escritorioId, clienteId, dados) {
      const banco = await clienteDoServidor();
      const linha = conferirExistente(
        await banco
          .from("contato_cliente")
          .insert({
            escritorio_id: escritorioId,
            cliente_id: clienteId,
            nome: dados.nome,
            cargo: dados.cargo,
            telefone: dados.telefone,
            email: dados.email,
            canal_preferido: dados.canalPreferido,
            recebe_avisos: dados.recebeAvisos,
          })
          .select("*")
          .single(),
      );
      return paraContato(linha);
    },

    async atualizar(escritorioId, clienteId, id, campos) {
      const banco = await clienteDoServidor();
      const mudanca: Database["public"]["Tables"]["contato_cliente"]["Update"] = {};
      if (campos.nome !== undefined) mudanca.nome = campos.nome;
      if (campos.cargo !== undefined) mudanca.cargo = campos.cargo;
      if (campos.telefone !== undefined) mudanca.telefone = campos.telefone;
      if (campos.email !== undefined) mudanca.email = campos.email;
      if (campos.canalPreferido !== undefined) mudanca.canal_preferido = campos.canalPreferido;
      if (campos.recebeAvisos !== undefined) mudanca.recebe_avisos = campos.recebeAvisos;
      const linha = conferir(
        await banco
          .from("contato_cliente")
          .update(mudanca)
          .eq("escritorio_id", escritorioId)
          .eq("cliente_id", clienteId)
          .eq("id", id)
          .select("*")
          .maybeSingle(),
      );
      return linha ? paraContato(linha) : null;
    },

    async excluir(escritorioId, clienteId, id) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("contato_cliente")
            .delete()
            .eq("escritorio_id", escritorioId)
            .eq("cliente_id", clienteId)
            .eq("id", id)
            .select("id"),
        ) ?? [];
      return linhas.length > 0;
    },
  };
}
