import { TETO_MENSAL_DE_TEXTOS, type ConfigIa, type UsoIa } from "@/shared/contratos/v1-ia";
import type { atualizarIaEntrada } from "@/shared/contratos/v1-ia";
import type { z } from "zod";
import type { Contexto } from "../portas";
import { dependenciasDaIa } from "./dependencias";

/** O mês do contador é o de São Paulo, o mesmo que o banco usa (`privado.mes_do_uso`). */
function mesAtual(agora: Date): string {
  const [ano, mes] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  })
    .format(agora)
    .split("-");
  return `${ano}-${mes}-01`;
}

export async function obterConfigIa(ctx: Contexto): Promise<ConfigIa> {
  const d = await dependenciasDaIa();
  const [config, uso] = await Promise.all([
    d.repositorio.config(ctx.escritorioId),
    d.repositorio.uso(ctx.escritorioId),
  ]);
  const mes = mesAtual(d.agora());
  return {
    ligada: config.ligada,
    tom: config.tom,
    modelo: d.modelo,
    teto: TETO_MENSAL_DE_TEXTOS,
    usadoNoMes: uso.find((u) => u.mes === mes)?.chamadas ?? 0,
  };
}

export async function atualizarConfigIa(
  ctx: Contexto,
  entrada: z.output<typeof atualizarIaEntrada>,
): Promise<ConfigIa> {
  const d = await dependenciasDaIa();
  await d.repositorio.salvarConfig(ctx.escritorioId, {
    ...(entrada.ligada !== undefined ? { ligada: entrada.ligada } : {}),
    ...(entrada.tom !== undefined ? { tom: entrada.tom } : {}),
  });
  return obterConfigIa(ctx);
}

export async function usoDaIa(ctx: Contexto): Promise<UsoIa> {
  const d = await dependenciasDaIa();
  const uso = await d.repositorio.uso(ctx.escritorioId);
  return { meses: uso.map((u) => ({ mes: u.mes, chamadas: u.chamadas, reservas: u.reservas })) };
}
