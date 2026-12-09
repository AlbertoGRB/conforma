import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { ignorarFaltando } from "@/server/analise/servico";
import { ok } from "@/server/respostas";
import { ignorarFaltandoEntrada } from "@/shared/contratos/v1-analise";

export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: "escrita",
    corpo: ignorarFaltandoEntrada,
    parametros: z.strictObject({ id: z.uuid() }),
  },
  async ({ ctx, corpo, parametros }) => ok(await ignorarFaltando(ctx, parametros.id, corpo.motivo)),
);
