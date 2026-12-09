import type { DadosDoMotor, VersaoDoMotor } from "@conforma/dominio/classificacao";
import type { ErroMotor } from "@conforma/dominio/motor";
import { z } from "zod";
import { lerConfig, type ConfigMotor } from "./config.ts";
import { lerJson } from "./json-sem-perda.ts";
import { Transporte, dependenciasPadrao, type Dependencias } from "./transporte.ts";

const PREFIXO = "/api/calculadora/dados-abertos";

export type ResultadoDaLeitura<T> = { ok: true; dados: T } | { ok: false; erro: ErroMotor };

export interface LeitorDeDadosAbertos {
  versao(): Promise<ResultadoDaLeitura<VersaoDoMotor>>;
  /** Lê as tabelas de classificação, NCM, NBS e fundamentação vigentes em `dataReferencia`. */
  tabelas(dataReferencia: string): Promise<ResultadoDaLeitura<DadosDoMotor>>;
}

// Objetos soltos: campo a mais no motor não derruba a cópia. Campo que falta, sim.
// O lerJson guarda como texto todo número com ponto ("60.0"), para dinheiro não perder precisão.
// Percentual de redução não é dinheiro: volta a número aqui.
const numero = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^-?\d+(\.\d+)?$/)
      .transform(Number),
  ])
  .nullish()
  .transform((v) => v ?? 0);
const texto = z
  .string()
  .nullish()
  .transform((v) => v ?? "");

const esquemaDaVersao = z.object({
  versaoApp: z.string().min(1),
  versaoDb: z.string().min(1),
  dataVersaoDb: z.string().min(1),
  descricaoVersaoDb: texto,
});

const esquemaDasClassificacoes = z.array(
  z.looseObject({
    codigo: z.string().min(1),
    descricao: z.string(),
    tipoAliquota: texto,
    nomenclatura: texto,
    descricaoTratamentoTributario: texto,
    percentualReducaoCbs: numero,
    percentualReducaoIbsUf: numero,
    percentualReducaoIbsMun: numero,
    dataAtualizacao: z.string().nullish(),
    tiposDfeClassificacao: z
      .array(z.looseObject({ sigla: z.string(), descricao: texto }))
      .nullish()
      .transform((v) => v ?? []),
  }),
);

const esquemaDasSituacoes = z.array(
  z.looseObject({
    codigo: z.string().min(1),
    descricao: texto,
    classificacoesTributarias: z
      .array(z.looseObject({ codigo: z.string().min(1) }))
      .nullish()
      .transform((v) => v ?? []),
  }),
);

const esquemaDasFundamentacoes = z.array(
  z.looseObject({
    codigoClassificacaoTributaria: z.string().min(1),
    texto,
    textoCurto: texto,
    referenciaNormativa: texto,
  }),
);

const esquemaDosNcms = z.array(z.looseObject({ ncm: z.string().min(1), descricao: texto }));
const esquemaDasNbs = z.array(z.looseObject({ codigo: z.string().min(1), descricao: texto }));

function erroDeContrato(mensagem: string): ErroMotor {
  return { tipo: "CONTRATO", codigo: "RESPOSTA_FORA_DO_CONTRATO", mensagem };
}

/**
 * Leitura dos dados abertos do motor do regime regular, usada pela rotina que copia as tabelas
 * para o banco. Tudo ou nada: qualquer falha devolve o erro e nenhuma tabela.
 */
export function criarLeitorDeDadosAbertos(
  config: ConfigMotor = lerConfig(),
  deps: Dependencias = dependenciasPadrao,
): LeitorDeDadosAbertos {
  const transporte = new Transporte(config, deps);

  async function pegar<S extends z.ZodType>(
    rota: string,
    esquema: S,
    parametros: Record<string, string> = {},
  ): Promise<ResultadoDaLeitura<z.output<S>>> {
    const consulta = new URLSearchParams(parametros).toString();
    const r = await transporte.chamar({
      motor: "regime-regular",
      metodo: "GET",
      rota: `${PREFIXO}${rota}${consulta ? `?${consulta}` : ""}`,
    });
    if (r.falha) return { ok: false, erro: r.falha };
    if (r.status !== 200) return { ok: false, erro: erroDeContrato(`${rota}: HTTP ${r.status}`) };
    let json: unknown;
    try {
      json = lerJson(r.texto);
    } catch {
      return { ok: false, erro: erroDeContrato(`${rota}: o corpo não é JSON`) };
    }
    const lido = esquema.safeParse(json);
    if (!lido.success) return { ok: false, erro: erroDeContrato(`${rota}: fora do contrato`) };
    return { ok: true, dados: lido.data };
  }

  const versao = () => pegar("/versao", esquemaDaVersao);

  return {
    versao,

    async tabelas(dataReferencia) {
      const inicio = await versao();
      if (!inicio.ok) return inicio;
      const data = { data: dataReferencia };

      const [classificacoes, situacoes, fundamentacoes, ncms, nbs] = await Promise.all([
        pegar("/classificacoes-tributarias/cbs-ibs", esquemaDasClassificacoes, data),
        pegar("/situacoes-tributarias/cbs-ibs", esquemaDasSituacoes, data),
        pegar("/fundamentacoes-legais", esquemaDasFundamentacoes, data),
        pegar("/ncm/vigentes", esquemaDosNcms, data),
        pegar("/nbs/lista", esquemaDasNbs, data),
      ]);
      if (!classificacoes.ok) return classificacoes;
      if (!situacoes.ok) return situacoes;
      if (!fundamentacoes.ok) return fundamentacoes;
      if (!ncms.ok) return ncms;
      if (!nbs.ok) return nbs;

      const comNbs = classificacoes.dados.filter((c) => c.nomenclatura.includes("NBS"));
      const aplicaveis = await Promise.all(
        comNbs.map((c) =>
          pegar("/nbs-aplicaveis", esquemaDasNbs, { cClassTrib: c.codigo, ...data }),
        ),
      );
      const nbsPorClassificacao: Record<string, string[]> = {};
      for (const [i, resultado] of aplicaveis.entries()) {
        if (!resultado.ok) return resultado;
        nbsPorClassificacao[(comNbs[i] as { codigo: string }).codigo] = resultado.dados.map(
          (n) => n.codigo,
        );
      }

      // Se o motor foi trocado no meio da leitura, as tabelas misturariam duas versões.
      const fim = await versao();
      if (!fim.ok) return fim;
      if (
        fim.dados.versaoApp !== inicio.dados.versaoApp ||
        fim.dados.versaoDb !== inicio.dados.versaoDb ||
        fim.dados.dataVersaoDb !== inicio.dados.dataVersaoDb
      ) {
        return {
          ok: false,
          erro: {
            tipo: "INDISPONIVEL",
            codigo: "VERSAO_MUDOU",
            mensagem: "O motor mudou de versão durante a leitura.",
          },
        };
      }

      return {
        ok: true,
        dados: {
          versao: inicio.dados,
          dataReferencia,
          classificacoes: classificacoes.dados.map((c) => ({
            codigo: c.codigo,
            descricao: c.descricao,
            tipoAliquota: c.tipoAliquota,
            nomenclatura: c.nomenclatura,
            descricaoTratamentoTributario: c.descricaoTratamentoTributario,
            percentualReducaoCbs: c.percentualReducaoCbs,
            percentualReducaoIbsUf: c.percentualReducaoIbsUf,
            percentualReducaoIbsMun: c.percentualReducaoIbsMun,
            dataAtualizacao: c.dataAtualizacao ?? null,
            tiposDfe: c.tiposDfeClassificacao.map((d) => ({
              sigla: d.sigla,
              descricao: d.descricao,
            })),
          })),
          situacoes: situacoes.dados.map((s) => ({
            codigo: s.codigo,
            descricao: s.descricao,
            classificacoes: s.classificacoesTributarias.map((c) => c.codigo),
          })),
          fundamentacoes: fundamentacoes.dados.map((f) => ({
            codigoClassificacaoTributaria: f.codigoClassificacaoTributaria,
            texto: f.texto,
            textoCurto: f.textoCurto,
            referenciaNormativa: f.referenciaNormativa,
          })),
          ncms: ncms.dados.map((n) => ({ ncm: n.ncm, descricao: n.descricao })),
          nbs: nbs.dados.map((n) => ({ codigo: n.codigo, descricao: n.descricao })),
          nbsPorClassificacao,
        },
      };
    },
  };
}
