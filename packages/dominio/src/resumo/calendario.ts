const NOMES_FIXOS: Record<string, string> = {
  "01-01": "Confraternização Universal",
  "04-21": "Tiradentes",
  "05-01": "Dia do Trabalho",
  "09-07": "Independência",
  "10-12": "Nossa Senhora Aparecida",
  "11-02": "Finados",
  "11-15": "Proclamação da República",
  "11-20": "Consciência Negra",
  "12-25": "Natal",
};

const DIA_MS = 24 * 60 * 60 * 1000;
const BRASILIA_MS = 3 * 60 * 60 * 1000;

function paraIso(utc: number): string {
  return new Date(utc).toISOString().slice(0, 10);
}

function ano(dia: string): number {
  return Number(dia.slice(0, 4));
}

/** Domingo de Páscoa pelo algoritmo de Meeus, Jones e Butcher. Devolve AAAA-MM-DD. */
export function pascoa(anoDaData: number): string {
  const a = anoDaData % 19;
  const b = Math.floor(anoDaData / 100);
  const c = anoDaData % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const diaDoMes = ((h + l - 7 * m + 114) % 31) + 1;
  return `${anoDaData}-${String(mes).padStart(2, "0")}-${String(diaDoMes).padStart(2, "0")}`;
}

/**
 * O nome do feriado nacional do dia, ou nulo. Carnaval e Corpus Christi são ponto facultativo e
 * ficam de fora; a Sexta-feira Santa vem da Páscoa.
 */
export function feriadoNacional(dia: string): string | null {
  const fixo = NOMES_FIXOS[dia.slice(5)];
  if (fixo) return fixo;
  const [a, m, d] = pascoa(ano(dia)).split("-").map(Number) as [number, number, number];
  const sextaSanta = paraIso(Date.UTC(a, m - 1, d) - 2 * DIA_MS);
  return dia === sextaSanta ? "Sexta-feira Santa" : null;
}

/** Segunda a sexta que não seja feriado nacional. */
export function ehDiaUtil(dia: string): boolean {
  const [a, m, d] = dia.split("-").map(Number) as [number, number, number];
  const diaDaSemana = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  if (diaDaSemana === 0 || diaDaSemana === 6) return false;
  return feriadoNacional(dia) === null;
}

/** O dia civil de Brasília (UTC-3, sem horário de verão) de um instante, como AAAA-MM-DD. */
export function diaDeBrasilia(instante: Date): string {
  return paraIso(instante.getTime() - BRASILIA_MS);
}
