/** `montarDados`: o retrato do relatório a partir do que a 004 devolveu. Puro: a hora entra por parâmetro. */
import type { Severidade } from "../analise/index.ts";
import type { Decimal } from "../motor/index.ts";
import { competenciaDoInstante, decimalPositivo } from "./formatar.ts";
import { corLegivel, nomeDoClienteNoRelatorio } from "./regras.ts";
import {
  TETO_DE_AVISOS_DE_FALTA,
  TETO_DE_CAUSAS,
  TETO_DE_NOTAS_NO_ANEXO,
  VERSAO_DO_MODELO,
  type AvisoDoRelatorio,
  type DadosDoRelatorio,
  type Linguagem,
  type OrigemDoRecado,
  type RecusaDoRelatorio,
  type SecaoDoRelatorio,
} from "./tipos.ts";

export type PlacarLido = {
  notasConferidas: number;
  conformidadeBp: number | null;
  abertas: number;
  corrigidas: number;
  ignoradas: number;
  porSeveridade: Record<Severidade, { apontadas: number }>;
  naoApuradas: number;
  simuladas: number;
  foraDaReforma: number;
  semAnalise: number;
  valorEmJogo: Decimal;
  valorEmJogo2027: Decimal | null;
  valorConferido: Decimal | null;
};
export type CausaLida = {
  codigo: DadosDoRelatorio["causas"][number]["codigo"];
  severidade: Severidade;
  simulado: boolean;
  notasAbertas: number;
  valorEmJogo: Decimal | null;
  exemplo: { titulo: string; orientacao: string };
};
export type FonteLida = {
  placar: PlacarLido;
  anterior: { competencia: string; conformidadeBp: number | null } | null;
  causas: CausaLida[];
  faltando: DadosDoRelatorio["faltando"];
  notas: { itens: DadosDoRelatorio["notas"]; total: number };
  versaoRegras: string;
  versaoMotor: string | null;
};
export type OpcoesDoRelatorio = {
  /** Instante do retrato (ISO). */
  agora: string;
  competencia: string;
  linguagem: Linguagem;
  secoes: SecaoDoRelatorio[];
  escritorio: { nome: string; corMarca: string | null; logoCaminho: string | null };
  cliente: {
    razaoSocial: string;
    nomeFantasia: string | null;
    regime: "regular" | "simples" | "mei";
    cnpj: string;
  };
  recado: { texto: string; origem: OrigemDoRecado } | null;
  logoOmitido?: boolean;
};

const ORDEM: Record<Severidade, number> = { bloqueia: 0, corrigir: 1, revisar: 2 };

/** Centavos de um Decimal em texto, para ordenar sem `number`. */
function centavos(d: Decimal | null): bigint {
  if (!d) return 0n;
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(d);
  if (!m) return 0n;
  const v = BigInt(m[2]!) * 100n + BigInt(((m[3] ?? "") + "00").slice(0, 2));
  return m[1] ? -v : v;
}

function comparar(x: bigint, y: bigint): number {
  return x > y ? 1 : x < y ? -1 : 0;
}

export function montarDados(
  f: FonteLida,
  o: OpcoesDoRelatorio,
): DadosDoRelatorio | { recusa: RecusaDoRelatorio; detalhe?: number } {
  const atual = competenciaDoInstante(o.agora);
  if (o.competencia > atual) return { recusa: "COMPETENCIA_FUTURA" };
  if (f.placar.semAnalise > 0) {
    return { recusa: "ANALISE_EM_ANDAMENTO", detalhe: f.placar.semAnalise };
  }
  if (f.placar.conformidadeBp === null) return { recusa: "SEM_NOTAS_CONFERIDAS" };

  const comPendencias = o.secoes.includes("pendencias");
  if (comPendencias && f.placar.abertas > 0 && f.causas.length === 0) {
    throw new Error("causas_inconsistentes");
  }

  const ordenadas = [...f.causas].sort(
    (a, b) =>
      ORDEM[a.severidade] - ORDEM[b.severidade] ||
      comparar(centavos(b.valorEmJogo), centavos(a.valorEmJogo)),
  );
  const causas = comPendencias ? ordenadas.slice(0, TETO_DE_CAUSAS) : [];
  const faltando = comPendencias ? f.faltando.slice(0, TETO_DE_AVISOS_DE_FALTA) : [];
  const notas = o.secoes.includes("anexo_de_notas")
    ? f.notas.itens.slice(0, TETO_DE_NOTAS_NO_ANEXO)
    : [];

  const nome = nomeDoClienteNoRelatorio(o.cliente);
  const avisos: AvisoDoRelatorio[] = [];
  if (o.competencia === atual) avisos.push("competencia_em_andamento");
  if (f.placar.valorEmJogo2027 !== null && o.secoes.includes("valor_em_jogo")) {
    avisos.push("projecao_2027_parcial");
  }
  if (o.logoOmitido) avisos.push("logo_omitido");
  if (nome.ocultado) avisos.push("nome_ocultado");
  if (f.placar.simuladas > 0) avisos.push("tem_simuladas");

  const anterior =
    f.anterior && f.anterior.conformidadeBp !== null
      ? { competencia: f.anterior.competencia, conformidadeBp: f.anterior.conformidadeBp }
      : null;

  return {
    versaoDoModelo: VERSAO_DO_MODELO,
    retratoEm: o.agora,
    competencia: o.competencia,
    linguagem: o.linguagem,
    secoes: o.secoes,
    escritorio: {
      nome: o.escritorio.nome,
      corHex: corLegivel(o.escritorio.corMarca),
      logoCaminho: o.logoOmitido ? null : o.escritorio.logoCaminho,
    },
    cliente: { nome: nome.nome, cnpj: o.cliente.cnpj, nomeOcultado: nome.ocultado },
    placar: {
      notasConferidas: f.placar.notasConferidas,
      conformidadeBp: f.placar.conformidadeBp,
      abertas: f.placar.abertas,
      corrigidas: f.placar.corrigidas,
      ignoradas: f.placar.ignoradas,
      bloqueiamApontadas: f.placar.porSeveridade.bloqueia.apontadas,
      naoApuradas: f.placar.naoApuradas,
      simuladas: f.placar.simuladas,
      foraDaReforma: f.placar.foraDaReforma,
      valorEmJogo: f.placar.valorEmJogo,
      valorEmJogo2027: f.placar.valorEmJogo2027,
      valorConferido: decimalPositivo(f.placar.valorConferido) ? f.placar.valorConferido : null,
    },
    anterior,
    causas: causas.map((c) => ({
      codigo: c.codigo,
      severidade: c.severidade,
      simulado: c.simulado,
      notasAbertas: c.notasAbertas,
      valorEmJogo: c.valorEmJogo,
      titulo: c.exemplo.titulo,
      orientacao: c.exemplo.orientacao,
    })),
    causasRestantes: comPendencias ? Math.max(0, ordenadas.length - causas.length) : 0,
    faltando,
    faltandoRestantes: comPendencias ? Math.max(0, f.faltando.length - faltando.length) : 0,
    notas,
    notasRestantes: o.secoes.includes("anexo_de_notas")
      ? Math.max(0, f.notas.total - notas.length)
      : 0,
    recado: o.recado && o.recado.texto.trim() ? o.recado : null,
    versoes: { regras: f.versaoRegras, motor: f.versaoMotor },
    avisos,
  };
}
