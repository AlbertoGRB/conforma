/** Formatadores do relatório: tudo em pt-BR, sem `number` para dinheiro. */
import type { Decimal } from "../motor/index.ts";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** Decimal em texto para "R$ 1.234,56": BigInt, arredonda meio para cima no centavo. */
export function formatarDinheiro(d: Decimal): string {
  const partes = /^(-?)(\d+)(?:\.(\d+))?$/.exec(d.trim());
  if (!partes) throw new Error("valor de dinheiro inválido");
  const [, sinal = "", inteiro = "0", fracao = ""] = partes;
  let centavos = BigInt(inteiro) * 100n + BigInt((fracao + "00").slice(0, 2));
  if (fracao.length > 2 && fracao.charCodeAt(2) >= 53) centavos += 1n;
  const reais = (centavos / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const resto = (centavos % 100n).toString().padStart(2, "0");
  return `${sinal && centavos !== 0n ? "-" : ""}R$ ${reais},${resto}`;
}

/** Verdadeiro quando o Decimal é maior que zero (sem passar por `number`). */
export function decimalPositivo(d: Decimal | null): boolean {
  if (d === null) return false;
  return /[1-9]/.test(d) && !d.trim().startsWith("-");
}

const SP = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function partesEmSaoPaulo(iso: string) {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) throw new Error("data inválida");
  const p = Object.fromEntries(SP.formatToParts(data).map((x) => [x.type, x.value]));
  return { ano: p.year!, mes: p.month!, dia: p.day!, hora: p.hour!, minuto: p.minute! };
}

/** "dd/MM/yyyy". Data pura passa direto; instante vira data de Brasília. */
export function formatarData(iso: string): string {
  const pura = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (pura) return `${pura[3]}/${pura[2]}/${pura[1]}`;
  const p = partesEmSaoPaulo(iso);
  return `${p.dia}/${p.mes}/${p.ano}`;
}

/** "dd/MM/yyyy às HH:mm", em Brasília. */
export function formatarDataEHora(iso: string): string {
  const p = partesEmSaoPaulo(iso);
  return `${p.dia}/${p.mes}/${p.ano} às ${p.hora}:${p.minuto}`;
}

/** Competência "yyyy-MM" da data de Brasília de um instante. */
export function competenciaDoInstante(iso: string): string {
  const p = partesEmSaoPaulo(iso);
  return `${p.ano}-${p.mes}`;
}

/** "novembro de 2026". */
export function formatarCompetencia(c: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(c);
  if (!m) throw new Error("competência inválida");
  return `${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

/** Só o nome do mês, "outubro". */
export function nomeDoMes(c: string): string {
  return formatarCompetencia(c).split(" de ")[0]!;
}

/**
 * "86,2%": sempre truncado, nunca arredonda para cima. Com pendência, 100,0% vira 99,9%.
 * Nulo (nenhuma nota conferida) não é percentual.
 */
export function formatarConformidade(bp: number | null, comPendencia = false): string {
  if (bp === null) return "não apurado";
  const limite = comPendencia ? 9999 : 10000;
  const decimos = Math.floor(Math.min(Math.max(bp, 0), limite) / 10);
  return `${Math.floor(decimos / 10)},${decimos % 10}%`;
}

/** "12.345.678/0001-90". Qualquer outra forma volta como veio. */
export function formatarCnpj(cnpj: string): string {
  const m = /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/.exec(cnpj);
  return m ? `${m[1]}.${m[2]}.${m[3]}/${m[4]}-${m[5]}` : cnpj;
}
