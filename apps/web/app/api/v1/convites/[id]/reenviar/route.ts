import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { aceito } from "@/server/respostas";
import { reenviarConvite } from "@/server/servicos/equipe";

export const POST = definirRota(
  {
    papeis: ["dono"],
    limite: ["escrita", "convite"],
    parametros: z.strictObject({ id: z.uuid() }),
  },
  async ({ ctx, parametros }) => aceito(await reenviarConvite(ctx, parametros.id)),
);
