import { trocarApelidoEntrada } from "@/shared/contratos/v1-entrada";

export const CHAVES_DA_ENTRADA = {
  config: ["entrada", "config"] as const,
};

export const DIAS_DO_PEDIDO = Array.from({ length: 28 }, (_, i) => i + 1);

export function textoDasNotasDoMes(quantidade: number): string {
  if (quantidade === 0) return "Nenhuma nota chegou por e-mail neste mês.";
  if (quantidade === 1) return "1 nota chegou por e-mail neste mês.";
  return `${quantidade.toLocaleString("pt-BR")} notas chegaram por e-mail neste mês.`;
}

export const ERRO_DO_APELIDO =
  "Use de 3 a 41 letras minúsculas, números ou hífen, começando por letra ou número.";

/** Apelido em branco vale: o servidor parte do nome do escritório. */
export function conferirApelido(
  texto: string,
): { ok: true; base: string | undefined } | { ok: false; erro: string } {
  const base = texto.trim();
  if (base === "") return { ok: true, base: undefined };
  const resultado = trocarApelidoEntrada.safeParse({ base });
  if (!resultado.success) return { ok: false, erro: ERRO_DO_APELIDO };
  return { ok: true, base: resultado.data.base };
}
