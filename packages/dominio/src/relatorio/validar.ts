/**
 * `dadosValidos`: conferência estrita do retrato. Campo fora da lista lança erro, e nenhum tipo
 * errado passa. Escrita à mão porque o domínio não depende de biblioteca de esquema.
 */
import { CODIGOS_DE_PENDENCIA, SEVERIDADES } from "../analise/index.ts";
import type { DadosDoRelatorio } from "./tipos.ts";

type Registro = Record<string, unknown>;

function falha(onde: string): never {
  throw new Error(`retrato inválido: ${onde}`);
}
function obj(x: unknown, chaves: readonly string[], onde: string): Registro {
  if (typeof x !== "object" || x === null || Array.isArray(x)) falha(onde);
  const r = x as Registro;
  const reais = Object.keys(r);
  if (reais.length !== chaves.length || reais.some((k) => !chaves.includes(k))) falha(onde);
  return r;
}
function txt(x: unknown, onde: string, max = 2000): string {
  if (typeof x !== "string" || x.length > max) falha(onde);
  return x;
}
function txtOuNulo(x: unknown, onde: string, max = 2000): string | null {
  return x === null ? null : txt(x, onde, max);
}
function inteiro(x: unknown, onde: string): number {
  if (typeof x !== "number" || !Number.isInteger(x) || x < 0) falha(onde);
  return x;
}
function decimal(x: unknown, onde: string): string {
  if (typeof x !== "string" || !/^-?\d{1,18}(\.\d{1,8})?$/.test(x)) falha(onde);
  return x;
}
function decimalOuNulo(x: unknown, onde: string): string | null {
  return x === null ? null : decimal(x, onde);
}
function umDe<T extends string>(x: unknown, opcoes: readonly T[], onde: string): T {
  if (typeof x !== "string" || !opcoes.includes(x as T)) falha(onde);
  return x as T;
}
function lista(x: unknown, max: number, onde: string): unknown[] {
  if (!Array.isArray(x) || x.length > max) falha(onde);
  return x;
}
function booleano(x: unknown, onde: string): boolean {
  if (typeof x !== "boolean") falha(onde);
  return x;
}
function competencia(x: unknown, onde: string): string {
  const c = txt(x, onde, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(c)) falha(onde);
  return c;
}

const MODELOS = ["nfe", "nfce", "nfse"] as const;
const AVISOS = [
  "competencia_em_andamento",
  "projecao_2027_parcial",
  "logo_omitido",
  "nome_ocultado",
  "tem_simuladas",
] as const;

export function dadosValidos(entrada: unknown): DadosDoRelatorio {
  const r = obj(
    entrada,
    [
      "versaoDoModelo",
      "retratoEm",
      "competencia",
      "linguagem",
      "secoes",
      "escritorio",
      "cliente",
      "placar",
      "anterior",
      "causas",
      "causasRestantes",
      "faltando",
      "faltandoRestantes",
      "notas",
      "notasRestantes",
      "recado",
      "versoes",
      "avisos",
    ],
    "raiz",
  );
  const esc = obj(r.escritorio, ["nome", "corHex", "logoCaminho"], "escritorio");
  const cli = obj(r.cliente, ["nome", "cnpj", "nomeOcultado"], "cliente");
  const p = obj(
    r.placar,
    [
      "notasConferidas",
      "conformidadeBp",
      "abertas",
      "corrigidas",
      "ignoradas",
      "bloqueiamApontadas",
      "naoApuradas",
      "simuladas",
      "foraDaReforma",
      "valorEmJogo",
      "valorEmJogo2027",
      "valorConferido",
    ],
    "placar",
  );
  const ant =
    r.anterior === null ? null : obj(r.anterior, ["competencia", "conformidadeBp"], "anterior");
  const rec = r.recado === null ? null : obj(r.recado, ["texto", "origem"], "recado");
  const ver = obj(r.versoes, ["regras", "motor"], "versoes");

  return {
    versaoDoModelo: inteiro(r.versaoDoModelo, "versaoDoModelo"),
    retratoEm: txt(r.retratoEm, "retratoEm", 40),
    competencia: competencia(r.competencia, "competencia"),
    linguagem: umDe(r.linguagem, ["dono", "fiscal"], "linguagem"),
    secoes: lista(r.secoes, 4, "secoes").map((s) =>
      umDe(s, ["resumo", "valor_em_jogo", "pendencias", "anexo_de_notas"], "secoes"),
    ),
    escritorio: {
      nome: txt(esc.nome, "escritorio.nome", 200),
      corHex: txt(esc.corHex, "escritorio.corHex", 7),
      logoCaminho: txtOuNulo(esc.logoCaminho, "escritorio.logoCaminho", 300),
    },
    cliente: {
      nome: txtOuNulo(cli.nome, "cliente.nome", 300),
      cnpj: txt(cli.cnpj, "cliente.cnpj", 18),
      nomeOcultado: booleano(cli.nomeOcultado, "cliente.nomeOcultado"),
    },
    placar: {
      notasConferidas: inteiro(p.notasConferidas, "placar.notasConferidas"),
      conformidadeBp: inteiro(p.conformidadeBp, "placar.conformidadeBp"),
      abertas: inteiro(p.abertas, "placar.abertas"),
      corrigidas: inteiro(p.corrigidas, "placar.corrigidas"),
      ignoradas: inteiro(p.ignoradas, "placar.ignoradas"),
      bloqueiamApontadas: inteiro(p.bloqueiamApontadas, "placar.bloqueiamApontadas"),
      naoApuradas: inteiro(p.naoApuradas, "placar.naoApuradas"),
      simuladas: inteiro(p.simuladas, "placar.simuladas"),
      foraDaReforma: inteiro(p.foraDaReforma, "placar.foraDaReforma"),
      valorEmJogo: decimal(p.valorEmJogo, "placar.valorEmJogo"),
      valorEmJogo2027: decimalOuNulo(p.valorEmJogo2027, "placar.valorEmJogo2027"),
      valorConferido: decimalOuNulo(p.valorConferido, "placar.valorConferido"),
    },
    anterior: ant
      ? {
          competencia: competencia(ant.competencia, "anterior.competencia"),
          conformidadeBp: inteiro(ant.conformidadeBp, "anterior.conformidadeBp"),
        }
      : null,
    causas: lista(r.causas, 10, "causas").map((x) => {
      const c = obj(
        x,
        ["codigo", "severidade", "simulado", "notasAbertas", "valorEmJogo", "titulo", "orientacao"],
        "causa",
      );
      return {
        codigo: umDe(c.codigo, CODIGOS_DE_PENDENCIA, "causa.codigo"),
        severidade: umDe(c.severidade, SEVERIDADES, "causa.severidade"),
        simulado: booleano(c.simulado, "causa.simulado"),
        notasAbertas: inteiro(c.notasAbertas, "causa.notasAbertas"),
        valorEmJogo: decimalOuNulo(c.valorEmJogo, "causa.valorEmJogo"),
        titulo: txt(c.titulo, "causa.titulo", 300),
        orientacao: txt(c.orientacao, "causa.orientacao", 600),
      };
    }),
    causasRestantes: inteiro(r.causasRestantes, "causasRestantes"),
    faltando: lista(r.faltando, 20, "faltando").map((x) => {
      const f = obj(
        x,
        ["tipo", "modelo", "serie", "numeroDe", "numeroAte", "competencia"],
        "faltando",
      );
      return {
        tipo: umDe(f.tipo, ["numeracao", "cliente_sem_nota"], "faltando.tipo"),
        modelo:
          f.modelo === null ? null : umDe(f.modelo, ["nfe", "nfce"] as const, "faltando.modelo"),
        serie: txtOuNulo(f.serie, "faltando.serie", 10),
        numeroDe: txtOuNulo(f.numeroDe, "faltando.numeroDe", 20),
        numeroAte: txtOuNulo(f.numeroAte, "faltando.numeroAte", 20),
        competencia:
          f.competencia === null ? null : competencia(f.competencia, "faltando.competencia"),
      };
    }),
    faltandoRestantes: inteiro(r.faltandoRestantes, "faltandoRestantes"),
    notas: lista(r.notas, 200, "notas").map((x) => {
      const n = obj(x, ["modelo", "numero", "serie", "emitidaEm", "piorSeveridade"], "nota");
      return {
        modelo: umDe(n.modelo, MODELOS, "nota.modelo"),
        numero: txt(n.numero, "nota.numero", 20),
        serie: txtOuNulo(n.serie, "nota.serie", 10),
        emitidaEm: txt(n.emitidaEm, "nota.emitidaEm", 40),
        piorSeveridade:
          n.piorSeveridade === null
            ? null
            : umDe(n.piorSeveridade, SEVERIDADES, "nota.piorSeveridade"),
      };
    }),
    notasRestantes: inteiro(r.notasRestantes, "notasRestantes"),
    recado: rec
      ? {
          texto: txt(rec.texto, "recado.texto", 1200),
          origem: umDe(rec.origem, ["ia", "reserva", "editado"], "recado.origem"),
        }
      : null,
    versoes: {
      regras: txt(ver.regras, "versoes.regras", 40),
      motor: txtOuNulo(ver.motor, "versoes.motor", 40),
    },
    avisos: lista(r.avisos, 5, "avisos").map((a) => umDe(a, AVISOS, "avisos")),
  };
}
