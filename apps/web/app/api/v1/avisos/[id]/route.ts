import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { detalheDoAviso } from "@/server/aviso/servico";
import { ok } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", parametros },
  async ({ ctx, parametros: p }) => ok(await detalheDoAviso(ctx, p.id)),
);
