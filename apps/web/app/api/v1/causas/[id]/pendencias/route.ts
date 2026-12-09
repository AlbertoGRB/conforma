import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { pendenciasDaCausa } from "@/server/analise/servico";
import { listarPendenciasDaCausaConsulta } from "@/shared/contratos/v1-analise";

export const GET = definirRota(
  {
    limite: "leitura",
    consulta: listarPendenciasDaCausaConsulta,
    parametros: z.strictObject({ id: z.uuid() }),
  },
  async ({ ctx, consulta, parametros }) => pendenciasDaCausa(ctx, parametros.id, consulta),
);
