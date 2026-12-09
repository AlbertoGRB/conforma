import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { dadosDaNota } from "@/server/aviso/servico";
import { ok } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota({ limite: "leitura", parametros }, async ({ ctx, parametros: p }) =>
  ok(await dadosDaNota(ctx, p.id)),
);
