import type { ConfigDeJanela, ProximoHorario } from "./tipos.ts";

/** Fuso único do MVP: a tabela do escritório ainda não tem coluna de fuso. */
export const FUSO_DO_ESCRITORIO = "America/Sao_Paulo";
export const INTERVALO_MINIMO_SEGUNDOS = 20;
export const INTERVALO_MAXIMO_SEGUNDOS = 45;

/** Transforma um número de 0 a 1 (Math.random) em um intervalo de 20 a 45 segundos. */
export function sortearIntervalo(aleatorio: number): number {
  const faixa = INTERVALO_MAXIMO_SEGUNDOS - INTERVALO_MINIMO_SEGUNDOS + 1;
  return INTERVALO_MINIMO_SEGUNDOS + Math.min(faixa - 1, Math.floor(aleatorio * faixa));
}

type DiaLocal = { ano: number; mes: number; dia: number };
type PartesLocais = DiaLocal & { segundosDoDia: number };

const formatadores = new Map<string, Intl.DateTimeFormat>();

function partesLocais(instante: Date, fuso: string): PartesLocais & { comoUtc: number } {
  let formatador = formatadores.get(fuso);
  if (!formatador) {
    formatador = new Intl.DateTimeFormat("en-CA", {
      timeZone: fuso,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatadores.set(fuso, formatador);
  }
  const valores: Record<string, number> = {};
  for (const parte of formatador.formatToParts(instante)) {
    if (parte.type !== "literal") valores[parte.type] = Number(parte.value);
  }
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = valores;
  return {
    ano: year,
    mes: month,
    dia: day,
    segundosDoDia: hour * 3600 + minute * 60 + second,
    comoUtc: Date.UTC(year, month - 1, day, hour, minute, second),
  };
}

/** Diferença entre o relógio do fuso e o UTC naquele instante, em milissegundos. */
function deslocamento(instante: Date, fuso: string): number {
  return partesLocais(instante, fuso).comoUtc - Math.floor(instante.getTime() / 1000) * 1000;
}

function segundosDe(hhmm: string): number {
  const [hora = "0", minuto = "0"] = hhmm.split(":");
  return Number(hora) * 3600 + Number(minuto) * 60;
}

/** O instante em que o relógio do fuso marca `hhmm` naquele dia. Dois passos cobrem a troca de horário de verão. */
function instanteLocal(dia: DiaLocal, hhmm: string, fuso: string): Date {
  const chute = Date.UTC(dia.ano, dia.mes - 1, dia.dia) + segundosDe(hhmm) * 1000;
  const primeiro = new Date(chute - deslocamento(new Date(chute), fuso));
  return new Date(chute - deslocamento(primeiro, fuso));
}

function diaSeguinte(dia: DiaLocal): DiaLocal {
  const amanha = new Date(Date.UTC(dia.ano, dia.mes - 1, dia.dia + 1));
  return { ano: amanha.getUTCFullYear(), mes: amanha.getUTCMonth() + 1, dia: amanha.getUTCDate() };
}

function mesmoDia(a: DiaLocal, b: DiaLocal): boolean {
  return a.ano === b.ano && a.mes === b.mes && a.dia === b.dia;
}

/** O dia do fuso que contém `instante`: da meia-noite local (inclusive) à meia-noite seguinte (exclusive). */
export function limitesDoDia(instante: Date, fuso: string): { inicio: Date; fim: Date } {
  const hoje = partesLocais(instante, fuso);
  return {
    inicio: instanteLocal(hoje, "00:00", fuso),
    fim: instanteLocal(diaSeguinte(hoje), "00:00", fuso),
  };
}

function paraDentroDaJanela(instante: Date, cfg: ConfigDeJanela): Date {
  const local = partesLocais(instante, cfg.fuso);
  if (local.segundosDoDia < segundosDe(cfg.janelaInicio)) {
    return instanteLocal(local, cfg.janelaInicio, cfg.fuso);
  }
  if (local.segundosDoDia >= segundosDe(cfg.janelaFim)) {
    return instanteLocal(diaSeguinte(local), cfg.janelaInicio, cfg.fuso);
  }
  return instante;
}

/**
 * Quando a próxima mensagem do número pode sair: respeita o intervalo desde o último envio, a janela
 * do dia no fuso do escritório e o teto diário. `enviadasHoje` conta o dia local de `agora`.
 * O intervalo sorteado (20 a 45 s) vem de fora para a função continuar pura.
 */
export function proximoHorario(
  agora: Date,
  cfg: ConfigDeJanela,
  enviadasHoje: number,
  teto: number,
  ultimoEnvio: Date | null,
  intervaloSegundos: number = INTERVALO_MINIMO_SEGUNDOS,
): Date {
  const depoisDoIntervalo = ultimoEnvio
    ? new Date(ultimoEnvio.getTime() + intervaloSegundos * 1000)
    : agora;
  const base = depoisDoIntervalo > agora ? depoisDoIntervalo : agora;
  const candidato = paraDentroDaJanela(base, cfg);

  const hoje = partesLocais(agora, cfg.fuso);
  if (enviadasHoje >= teto && mesmoDia(partesLocais(candidato, cfg.fuso), hoje)) {
    return paraDentroDaJanela(instanteLocal(diaSeguinte(hoje), cfg.janelaInicio, cfg.fuso), cfg);
  }
  return candidato;
}

// A assinatura congelada é a de cinco argumentos; o sexto é opcional.
proximoHorario satisfies ProximoHorario;
