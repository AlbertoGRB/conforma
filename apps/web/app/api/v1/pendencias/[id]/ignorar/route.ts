import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { baixarPendencia } from "@/server/analise/servico";
import { ok } from "@/server/respostas";
import { ignorarEntrada } from "@/shared/contratos/v1-analise";

export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: "escrita",
    corpo: ignorarEntrada,
    parametros: z.strictObject({ id: z.uuid() }),
  },
  async ({ ctx, corpo, parametros }) =>
    ok(await baixarPendencia(ctx, "ignorar", parametros.id, corpo.motivo)),
);
