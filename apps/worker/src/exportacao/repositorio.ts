import type { Readable } from "node:stream";
import type { ClienteDoBanco } from "../base.ts";
import { ErroTemporario } from "../fila.ts";
import type {
  ArmazenamentoDaExportacao,
  AvisoDaPagina,
  ClienteDaPagina,
  NotaDaPagina,
  PendenciaDaPagina,
  RepositorioDaExportacao,
} from "./portas.ts";

/** Erro do banco é passageiro: a rotina repete. Nada do erro vai para o log. */
function conferir<T>(resposta: { data: T; error: { code?: string } | null }): T {
  if (resposta.error) throw new ErroTemporario("banco indisponível", 30);
  return resposta.data;
}

/** Consulta que devolve lista: sem erro, `data` vazio vira lista vazia. */
function lista<T>(resposta: { data: T[] | null; error: { code?: string } | null }): T[] {
  return conferir(resposta) ?? [];
}

const IDS_POR_CONSULTA = 100;

function emLotes<T>(itens: T[], tamanho: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}

/** `numeric(15,2)` chega como número do JSON; duas casas fixas para o texto decimal. */
function decimalComDuasCasas(valor: number | string): string {
  return Number(valor).toFixed(2);
}

/**
 * O worker usa service_role, que ignora o RLS: toda consulta abaixo filtra `escritorio_id` e pede só
 * as colunas que viram planilha. Nada de `lida` inteiro (destinatário), `caminho_xml`, `texto`,
 * `assunto` ou contato.
 */
export function criarRepositorioDaExportacao(banco: ClienteDoBanco): RepositorioDaExportacao {
  return {
    async paraGerar(limite) {
      const linhas =
        conferir(await banco.rpc("exportacoes_para_gerar", { p_limite: limite })) ?? [];
      return linhas.map((l) => ({ exportacaoId: l.exportacao_id, escritorioId: l.escritorio_id }));
    },
    async iniciar(id) {
      return conferir(await banco.rpc("iniciar_exportacao", { p_exportacao: id })) === true;
    },
    async devolver(id) {
      conferir(await banco.rpc("devolver_exportacao", { p_exportacao: id }));
    },
    async concluir(id, tamanhoBytes) {
      return (
        conferir(
          await banco.rpc("concluir_exportacao", { p_exportacao: id, p_tamanho: tamanhoBytes }),
        ) === true
      );
    },
    async falhar(id, motivo) {
      conferir(await banco.rpc("falhar_exportacao", { p_exportacao: id, p_erro: motivo }));
    },

    async clientes(escritorioId, depoisDe, limite) {
      let consulta = banco
        .from("cliente")
        .select(
          "id, cnpj, razao_social, nome_fantasia, regime, uf, municipio_ibge, situacao, criado_em",
        )
        .eq("escritorio_id", escritorioId)
        .order("id")
        .limit(limite);
      if (depoisDe) consulta = consulta.gt("id", depoisDe);
      return lista(await consulta).map((c): ClienteDaPagina => ({
        id: c.id,
        cnpj: c.cnpj,
        razaoSocial: c.razao_social,
        nomeFantasia: c.nome_fantasia,
        regime: c.regime,
        uf: c.uf,
        municipioIbge: c.municipio_ibge,
        situacao: c.situacao,
        criadoEm: c.criado_em,
      }));
    },

    async notas(escritorioId, depoisDe, limite) {
      let consulta = banco
        .from("nota")
        .select(
          "id, cliente_id, chave, modelo, numero, serie, emitida_em, valor_total, situacao, emitente_cnpj:lida->emitente->>cnpj",
        )
        .eq("escritorio_id", escritorioId)
        .order("id")
        .limit(limite);
      if (depoisDe) consulta = consulta.gt("id", depoisDe);
      const notas = lista(await consulta);

      const atuais = new Map<
        string,
        { analiseId: string; resultado: string; simulada: boolean; pendenciasAbertas: number }
      >();
      for (const lote of emLotes(
        notas.map((n) => n.id),
        IDS_POR_CONSULTA,
      )) {
        const linhas = lista(
          await banco
            .from("analise_atual")
            .select("nota_id, analise_id, resultado, simulado, pendencias_abertas")
            .eq("escritorio_id", escritorioId)
            .in("nota_id", lote),
        );
        for (const a of linhas) {
          atuais.set(a.nota_id, {
            analiseId: a.analise_id,
            resultado: a.resultado,
            simulada: a.simulado,
            pendenciasAbertas: a.pendencias_abertas,
          });
        }
      }

      const versoes = new Map<string, { motor: string; base: string }>();
      const analiseIds = [...new Set([...atuais.values()].map((a) => a.analiseId))];
      for (const lote of emLotes(analiseIds, IDS_POR_CONSULTA)) {
        const linhas = lista(
          await banco
            .from("analise")
            .select("id, versao_regras, versao_motor_chave")
            .eq("escritorio_id", escritorioId)
            .in("id", lote),
        );
        for (const a of linhas) {
          versoes.set(a.id, { motor: a.versao_motor_chave, base: a.versao_regras });
        }
      }

      return notas.map((n): NotaDaPagina => {
        const atual = atuais.get(n.id);
        const versao = atual ? versoes.get(atual.analiseId) : undefined;
        const emitente = (n as { emitente_cnpj?: unknown }).emitente_cnpj;
        return {
          id: n.id,
          clienteId: n.cliente_id,
          chave: n.chave,
          modelo: n.modelo,
          numero: n.numero,
          serie: n.serie,
          emitidaEm: n.emitida_em,
          cnpjEmitente: typeof emitente === "string" ? emitente : null,
          valorTotal: decimalComDuasCasas(n.valor_total),
          situacaoDaNota: n.situacao,
          resultadoDaAnalise: atual?.resultado ?? null,
          simulada: atual?.simulada ?? null,
          pendenciasAbertas: atual?.pendenciasAbertas ?? null,
          versaoDoMotor: versao?.motor ?? null,
          versaoDaBase: versao?.base ?? null,
        };
      });
    },

    async pendencias(escritorioId, depoisDe, limite) {
      let consulta = banco
        .from("pendencia")
        .select(
          "id, cliente_id, nota_id, codigo, severidade, item, campo, impacto_centavos, simulado, situacao, detectada_em, baixada_em",
        )
        .eq("escritorio_id", escritorioId)
        .order("id")
        .limit(limite);
      if (depoisDe) consulta = consulta.gt("id", depoisDe);
      const pendencias = lista(await consulta);

      const chaves = new Map<string, string>();
      for (const lote of emLotes(
        [...new Set(pendencias.map((p) => p.nota_id))],
        IDS_POR_CONSULTA,
      )) {
        const notas = lista(
          await banco
            .from("nota")
            .select("id, chave")
            .eq("escritorio_id", escritorioId)
            .in("id", lote),
        );
        for (const n of notas) chaves.set(n.id, n.chave);
      }

      return pendencias.map((p): PendenciaDaPagina => ({
        id: p.id,
        clienteId: p.cliente_id,
        chaveDaNota: chaves.get(p.nota_id) ?? "",
        causa: p.codigo,
        severidade: p.severidade,
        item: p.item,
        campo: p.campo,
        impactoCentavos: p.impacto_centavos,
        simulada: p.simulado,
        situacao: p.situacao,
        detectadaEm: p.detectada_em,
        baixadaEm: p.baixada_em,
      }));
    },

    async avisos(escritorioId, depoisDe, limite) {
      let consulta = banco
        .from("aviso")
        .select("id, cliente_id, canal_pedido, situacao, criado_em, enfileirado_em")
        .eq("escritorio_id", escritorioId)
        .order("id")
        .limit(limite);
      if (depoisDe) consulta = consulta.gt("id", depoisDe);
      return lista(await consulta).map((a): AvisoDaPagina => ({
        id: a.id,
        clienteId: a.cliente_id,
        canal: a.canal_pedido,
        situacao: a.situacao,
        criadoEm: a.criado_em,
        enfileiradoEm: a.enfileirado_em,
      }));
    },

    async cnpjsDosClientes(escritorioId, ids) {
      const cnpjs = new Map<string, string>();
      for (const lote of emLotes(ids, IDS_POR_CONSULTA)) {
        const linhas = lista(
          await banco
            .from("cliente")
            .select("id, cnpj")
            .eq("escritorio_id", escritorioId)
            .in("id", lote),
        );
        for (const c of linhas) cnpjs.set(c.id, c.cnpj);
      }
      return cnpjs;
    },

    async vencidas(limite) {
      const linhas = conferir(await banco.rpc("limpar_exportacoes", { p_limite: limite })) ?? [];
      return linhas.map((l) => ({ exportacaoId: l.exportacao_id, caminho: l.caminho }));
    },
    async marcarExpiradas(ids) {
      conferir(await banco.rpc("marcar_exportacoes_expiradas", { p_exportacoes: ids }));
    },
    async orfas(limite) {
      const linhas = conferir(await banco.rpc("exportacoes_orfas", { p_limite: limite })) ?? [];
      return linhas.map((l) => l.caminho);
    },
  };
}

/** Bucket privado pelo cliente com service_role. O ZIP vai como fluxo, sem juntar na memória. */
export function criarArmazenamentoDaExportacao(banco: ClienteDoBanco): ArmazenamentoDaExportacao {
  return {
    async gravar(caminho, fluxo: Readable) {
      const { error } = await banco.storage.from("exportacoes").upload(caminho, fluxo, {
        contentType: "application/zip",
        upsert: true,
        duplex: "half",
      });
      if (error) throw new Error("gravação no Storage falhou");
    },
    async apagar(caminhos) {
      if (caminhos.length === 0) return;
      const { error } = await banco.storage.from("exportacoes").remove(caminhos);
      if (error) throw new ErroTemporario("armazenamento indisponível", 60);
    },
  };
}
