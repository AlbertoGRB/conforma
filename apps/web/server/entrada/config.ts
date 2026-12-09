import type { z } from "zod";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import type {
  ConfigEntrada,
  atualizarEntradaEntrada,
  trocarApelidoEntrada,
} from "@/shared/contratos/v1-entrada";
import { dependenciasDaEntrada } from "./dependencias";
import type { ConfigLinha } from "./portas";

/** Primeiro instante do mês em Brasília (UTC-3, sem horário de verão), que é como a equipe conta o mês. */
function inicioDoMes(agora: Date): Date {
  const emBrasilia = new Date(agora.getTime() - 3 * 3600 * 1000);
  return new Date(Date.UTC(emBrasilia.getUTCFullYear(), emBrasilia.getUTCMonth(), 1, 3));
}

async function montar(ctx: Contexto, linha: ConfigLinha): Promise<ConfigEntrada> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();
  return {
    endereco: `${linha.apelido}@notas.${e.dominioDoEmail()}`,
    apelido: linha.apelido,
    emailLigado: linha.emailLigado,
    retencaoDias: linha.retencaoDias,
    diaPedido: linha.diaPedido,
    pedidoLigado: linha.pedidoLigado,
    notasDoMesPeloEmail: await e.entrada.notasDoMesPeloEmail(
      ctx.escritorioId,
      inicioDoMes(d.agora()),
    ),
  };
}

const naoEncontrada = () =>
  new ErroDeRota("NAO_ENCONTRADO", "Configuração de entrada não encontrada.");

export async function obterEntrada(ctx: Contexto): Promise<ConfigEntrada> {
  const e = await dependenciasDaEntrada();
  const linha = await e.entrada.obterConfig(ctx.escritorioId);
  if (!linha) throw naoEncontrada();
  return montar(ctx, linha);
}

export async function atualizarEntrada(
  ctx: Contexto,
  entrada: z.output<typeof atualizarEntradaEntrada>,
): Promise<ConfigEntrada> {
  const e = await dependenciasDaEntrada();
  const campos = Object.fromEntries(Object.entries(entrada).filter(([, v]) => v !== undefined));
  const linha = await e.entrada.atualizarConfig(ctx.escritorioId, campos);
  if (!linha) throw naoEncontrada();
  return montar(ctx, linha);
}

export async function trocarApelido(
  ctx: Contexto,
  entrada: z.output<typeof trocarApelidoEntrada>,
): Promise<ConfigEntrada> {
  const e = await dependenciasDaEntrada();
  await e.entrada.trocarApelido(ctx.escritorioId, entrada.base);
  return obterEntrada(ctx);
}
