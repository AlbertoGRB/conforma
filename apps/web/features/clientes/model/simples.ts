import { z } from "zod";
import { salvarSimplesEntrada } from "@/shared/contratos/v1-analise";

export type LinhaDeAliquota = { competencia: string; pIBS: string; pCBS: string };

const percentual = /^\d{1,3}(\.\d{1,6})?$/;
const competencia = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A pessoa digita "0,9"; a API quer "0.9". */
export const virgulaParaPonto = (texto: string) => texto.trim().replace(",", ".");
export const pontoParaVirgula = (texto: string) => texto.replace(".", ",");

export type ErrosDoSimples = {
  atividade?: string;
  /** Por índice da linha e campo. */
  linhas: Record<number, Partial<Record<"competencia" | "pIBS" | "pCBS", string>>>;
  geral?: string;
};

/** Valida no formato do contrato da 004 (o mesmo Zod estrito) e devolve erros por campo. */
export function validarSimples(
  atividade: string,
  linhas: LinhaDeAliquota[],
): { corpo: z.input<typeof salvarSimplesEntrada> | null; erros: ErrosDoSimples } {
  const erros: ErrosDoSimples = { linhas: {} };
  const cAtivSN = atividade.trim() === "" ? null : atividade.trim();
  if (cAtivSN !== null && !/^\d{2}$/.test(cAtivSN))
    erros.atividade = "A atividade tem dois dígitos, por exemplo 01.";
  if (linhas.length > 36) erros.geral = "No máximo 36 competências.";
  const convertidas = linhas.map((l, i) => {
    const e: ErrosDoSimples["linhas"][number] = {};
    if (!competencia.test(l.competencia.trim()))
      e.competencia = "Use o formato aaaa-mm, por exemplo 2026-11.";
    const ibs = virgulaParaPonto(l.pIBS);
    const cbs = virgulaParaPonto(l.pCBS);
    if (!percentual.test(ibs)) e.pIBS = "Digite um percentual, por exemplo 0,9.";
    if (!percentual.test(cbs)) e.pCBS = "Digite um percentual, por exemplo 0,9.";
    if (Object.keys(e).length) erros.linhas[i] = e;
    return { competencia: l.competencia.trim(), pIBS: ibs, pCBS: cbs };
  });
  const repetidas = new Set<string>();
  convertidas.forEach((l, i) => {
    if (repetidas.has(l.competencia))
      erros.linhas[i] = { ...erros.linhas[i], competencia: "Esta competência já está na lista." };
    repetidas.add(l.competencia);
  });
  const temErro = erros.atividade || erros.geral || Object.keys(erros.linhas).length > 0;
  if (temErro) return { corpo: null, erros };
  const corpo = { cAtivSN, aliquotas: convertidas };
  return salvarSimplesEntrada.safeParse(corpo).success
    ? { corpo, erros }
    : { corpo: null, erros: { ...erros, geral: "Confira os campos." } };
}
