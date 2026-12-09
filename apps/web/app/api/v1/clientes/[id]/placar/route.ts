import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { placarDoCliente } from "@/server/analise/servico";
import { ok } from "@/server/respostas";
import { placarDoClienteConsulta } from "@/shared/contratos/v1-analise";

export const GET = definirRota(
  {
    limite: "leitura",
    consulta: placarDoClienteConsulta,
    parametros: z.strictObject({ id: z.uuid() }),
  },
  async ({ ctx, consulta, parametros }) => ok(await placarDoCliente(ctx, parametros.id, consulta)),
);
