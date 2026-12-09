import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { obterCausa } from "@/server/analise/servico";
import { ok } from "@/server/respostas";

export const GET = definirRota(
  { limite: "leitura", parametros: z.strictObject({ id: z.uuid() }) },
  async ({ ctx, parametros }) => ok(await obterCausa(ctx, parametros.id)),
);
