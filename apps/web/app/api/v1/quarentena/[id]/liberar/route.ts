import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { liberarQuarentena } from "@/server/entrada/quarentena";
import { ok } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", parametros },
  async ({ ctx, parametros: p }) => ok(await liberarQuarentena(ctx, p.id)),
);
