import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { analiseDaNota } from "@/server/analise/servico";
import { ok } from "@/server/respostas";

export const GET = definirRota(
  { limite: "leitura", parametros: z.strictObject({ id: z.uuid() }) },
  async ({ ctx, parametros }) => ok(await analiseDaNota(ctx, parametros.id)),
);
