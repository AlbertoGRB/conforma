import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { criarLink, listarLinks } from "@/server/entrada/links";
import { criado, ok } from "@/server/respostas";
import { criarLinkEnvioEntrada } from "@/shared/contratos/v1-entrada";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", parametros },
  async ({ ctx, parametros: p }) => ok(await listarLinks(ctx, p.id)),
);

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", corpo: criarLinkEnvioEntrada, parametros },
  async ({ ctx, corpo, parametros: p }) => criado(await criarLink(ctx, p.id, corpo)),
);
