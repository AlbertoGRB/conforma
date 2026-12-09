import { formatarPercentual } from "@/shared/lib/formatar-decimal";

/** 22030000 vira 2203.00.00. */
export function formatarNcm(ncm: string): string {
  return /^\d{8}$/.test(ncm) ? `${ncm.slice(0, 4)}.${ncm.slice(4, 6)}.${ncm.slice(6)}` : ncm;
}

/** 101011100 vira 1.0101.11.00. */
export function formatarNbs(nbs: string): string {
  return /^\d{9}$/.test(nbs)
    ? `${nbs.slice(0, 1)}.${nbs.slice(1, 5)}.${nbs.slice(5, 7)}.${nbs.slice(7)}`
    : nbs;
}

/** 60 vira "60,00%". */
export function formatarReducao(valor: number): string {
  return formatarPercentual(String(valor));
}
