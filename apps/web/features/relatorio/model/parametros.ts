import { z } from "zod";
import { ultimasCompetencias } from "@/features/analise";

const clienteId = z.uuid();
const competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export type ParametrosDaUrl = { clienteId?: string; competencia?: string };

/** A ponte da Pendências abre a tela pela URL. Valor inválido é ignorado, campo a campo. */
export function parametrosDaUrl(params: URLSearchParams): ParametrosDaUrl {
  const resultado: ParametrosDaUrl = {};
  const cliente = clienteId.safeParse(params.get("clienteId"));
  if (cliente.success) resultado.clienteId = cliente.data;
  const mes = competencia.safeParse(params.get("competencia"));
  if (mes.success) resultado.competencia = mes.data;
  return resultado;
}

/**
 * As últimas `quantidade` competências (a atual primeiro), contadas no fuso de Brasília como nas
 * outras telas, mais a pedida pela URL se ficar de fora.
 */
export function competenciasParaEscolher(hoje: Date, quantidade = 18, extra?: string): string[] {
  const lista = ultimasCompetencias(quantidade, hoje);
  if (extra && !lista.includes(extra)) lista.push(extra);
  return lista;
}
