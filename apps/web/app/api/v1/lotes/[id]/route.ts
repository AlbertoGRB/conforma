import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { obterLote } from "@/server/entrada/lotes";
import { ok } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota({ limite: "leitura", parametros }, async ({ ctx, parametros: p }) =>
  ok(await obterLote(ctx, p.id)),
);
