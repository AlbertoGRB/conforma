import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { baixarPendencia } from "@/server/analise/servico";
import { ok } from "@/server/respostas";
import { semCorpo } from "@/shared/contratos/v1-analise";

export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: "escrita",
    corpo: semCorpo,
    parametros: z.strictObject({ id: z.uuid() }),
  },
  async ({ ctx, parametros }) => ok(await baixarPendencia(ctx, "corrigir", parametros.id, null)),
);
