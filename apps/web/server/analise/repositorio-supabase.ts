import { clienteDoServidor } from "@/adapters/supabase/servidor";
import type { Database, Json } from "@/adapters/supabase/tipos-banco";
import type { VersaoMotor } from "@conforma/dominio/motor";
import { ErroDeRota } from "../erros";
import type {
  DetalheDaAnalise,
  LinhaDaCausa,
  LinhaDaNota,
  LinhaDaPendencia,
  LinhaDeNotaFaltando,
  LinhaDoPlacar,
  Paginado,
  RepositorioDaAnalise,
  SimplesLido,
} from "./portas";

type ErroDoPostgres = { code?: string; message?: string } | null;
type Funcoes = Database["public"]["Functions"];
type NomeDaFuncao = keyof Funcoes & string;
/** O gerador de tipos não marca argumento nulo; nas funções da 004, `null` quer dizer "sem filtro". */
type ArgsComNulos<N> = N extends NomeDaFuncao
  ? { [K in keyof Funcoes[N]["Args"]]: Funcoes[N]["Args"][K] | null }
  : never;

const REGRAS: Record<string, [string, string]> = {
  conta_suspensa: ["conta", "CONTA_SUSPENSA"],
  escopo_grande: ["escopo", "ESCOPO_GRANDE"],
  cliente_inativo: ["cliente", "CLIENTE_INATIVO"],
  competencia_futura: ["competencia", "COMPETENCIA_FUTURA"],
};

/** Traduz o que o Postgres recusou. A mensagem do banco nunca sobe: só o código fixo que a função levantou. */
function traduzir(erro: NonNullable<ErroDoPostgres>): Error {
  const texto = erro.message ?? "";
  if (erro.code === "42501") {
    return new ErroDeRota("SEM_PERMISSAO", "Você não tem permissão para isso.");
  }
  if (erro.code === "P0001") {
    for (const [chave, [campo, codigo]] of Object.entries(REGRAS)) {
      if (texto.includes(chave)) {
        return new ErroDeRota("REGRA_DE_NEGOCIO", "A operação não é permitida nesta situação.", [
          { campo, codigo },
        ]);
      }
    }
  }
  if (erro.code === "22023") {
    const campo = texto.includes("motivo_obrigatorio") ? "motivo" : "corpo";
    return new ErroDeRota("VALIDACAO", "Dado inválido.", [{ campo, codigo: "invalido" }]);
  }
  return new Error(`consulta falhou (${erro.code ?? "sem código"})`);
}

/**
 * O nome e os argumentos são conferidos pelos tipos gerados do banco. O jsonb volta como `Json`,
 * então quem chama diz o formato da porta.
 */
async function rpc<N extends NomeDaFuncao>(nome: N, args: ArgsComNulos<N>): Promise<unknown> {
  const banco = await clienteDoServidor();
  const { data, error } = await banco.rpc(nome, args as Funcoes[N]["Args"]);
  if (error) throw traduzir(error);
  return data;
}

/** Com a sessão da pessoa: as funções `public` conferem escritório e papel, e o RLS vale nas leituras. */
export function criarRepositorioDaAnalise(): RepositorioDaAnalise {
  return {
    async placar(f) {
      const linhas = await (rpc("placar_dos_clientes", {
        p_competencia: f.competencia ?? null,
        p_cliente: f.clienteId ?? null,
        p_responsavel: f.responsavelId ?? null,
      }) as Promise<LinhaDoPlacar[] | null>);
      return linhas ?? [];
    },

    async versoesDoMotor(clienteId, competencia) {
      const versoes = await (rpc("versoes_do_motor", {
        p_cliente: clienteId,
        p_competencia: competencia ?? null,
      }) as Promise<VersaoMotor[] | null>);
      return versoes ?? [];
    },

    causas: (f) =>
      rpc("listar_causas", {
        p_id: f.id ?? null,
        p_situacao: f.situacao ?? null,
        p_severidade: f.severidade ?? null,
        p_codigo: f.codigo ?? null,
        p_cliente: f.clienteId ?? null,
        p_responsavel: f.responsavelId ?? null,
        p_competencia: f.competencia ?? null,
        p_simulado: f.simulado ?? null,
        p_ordem: f.ordem,
        p_pagina: f.pagina,
        p_por_pagina: f.porPagina,
      }) as Promise<Paginado<LinhaDaCausa>>,

    pendenciasDaCausa: (causaId, f) =>
      rpc("listar_pendencias_da_causa", {
        p_causa: causaId,
        p_situacao: f.situacao ?? null,
        p_pagina: f.pagina,
        p_por_pagina: f.porPagina,
      }) as Promise<Paginado<LinhaDaPendencia>>,

    notas: (f) =>
      rpc("listar_notas_analisadas", {
        p_cliente: f.clienteId ?? null,
        p_competencia: f.competencia ?? null,
        p_resultado: f.resultado ?? null,
        p_motivo: f.motivo ?? null,
        p_modelo: f.modelo ?? null,
        p_numero: f.numero ?? null,
        p_com_pendencia_aberta: f.comPendenciaAberta ?? null,
        p_chave: f.chave ?? null,
        p_nota: null,
        p_pagina: f.pagina,
        p_por_pagina: f.porPagina,
      }) as Promise<Paginado<LinhaDaNota>>,

    detalhe: (notaId) =>
      rpc("detalhe_da_analise", { p_nota: notaId }) as Promise<DetalheDaAnalise | null>,

    faltando: (f) =>
      rpc("listar_nota_faltando", {
        p_tipo: f.tipo ?? null,
        p_cliente: f.clienteId ?? null,
        p_situacao: f.situacao ?? null,
        p_id: f.id ?? null,
        p_pagina: f.pagina,
        p_por_pagina: f.porPagina,
      }) as Promise<Paginado<LinhaDeNotaFaltando>>,

    baixarCausa: (acao, id, motivo) =>
      rpc(
        `${acao}_causa`,
        acao === "ignorar" ? { p_causa: id, p_motivo: motivo ?? null } : { p_causa: id },
      ) as Promise<number | null>,

    baixarPendencia: (acao, id, motivo) =>
      rpc(
        `${acao}_pendencia`,
        acao === "ignorar" ? { p_pendencia: id, p_motivo: motivo ?? null } : { p_pendencia: id },
      ) as Promise<number | null>,

    ignorarFaltando: (id, motivo) =>
      rpc("ignorar_nota_faltando", { p_aviso: id, p_motivo: motivo }) as Promise<number | null>,

    async lerSimples(clienteId) {
      const banco = await clienteDoServidor();
      const cliente = await banco.from("cliente").select("id").eq("id", clienteId);
      if (cliente.error) throw traduzir(cliente.error);
      if (!cliente.data?.length) return null;
      const config = await banco
        .from("config_simples_cliente")
        .select("c_ativ_sn")
        .eq("cliente_id", clienteId);
      if (config.error) throw traduzir(config.error);
      const aliquotas = await banco
        .from("aliquota_simples_cliente")
        .select("competencia, p_ibs, p_cbs")
        .eq("cliente_id", clienteId);
      if (aliquotas.error) throw traduzir(aliquotas.error);
      const lido: SimplesLido = {
        cAtivSN: (config.data?.[0]?.c_ativ_sn as string | null | undefined) ?? null,
        aliquotas: (aliquotas.data ?? [])
          .map((l) => ({
            competencia: String(l.competencia).slice(0, 7),
            pIBS: String(l.p_ibs),
            pCBS: String(l.p_cbs),
          }))
          .sort((a, b) => a.competencia.localeCompare(b.competencia)),
      };
      return lido;
    },

    salvarSimples: (clienteId, cAtivSN, aliquotas) =>
      rpc("salvar_simples_do_cliente", {
        p_cliente: clienteId,
        p_c_ativ_sn: cAtivSN,
        p_aliquotas: aliquotas as Json,
      }) as Promise<boolean>,

    reanalisar(alvo, idRequisicao) {
      const nota = "notaId" in alvo;
      return rpc("pedir_reanalise", {
        p_nota: nota ? alvo.notaId : null,
        p_cliente: nota ? null : alvo.clienteId,
        p_competencia: nota ? null : (alvo.competencia ?? null),
        p_id_requisicao: idRequisicao,
      }) as Promise<number | null>;
    },
  };
}
