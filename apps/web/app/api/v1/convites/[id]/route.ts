import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { semConteudo } from "@/server/respostas";
import { cancelarConvite } from "@/server/servicos/equipe";

export const DELETE = definirRota(
  { papeis: ["dono"], limite: "escrita", parametros: z.strictObject({ id: z.uuid() }) },
  async ({ ctx, parametros }) => {
    await cancelarConvite(ctx, parametros.id);
    return semConteudo();
  },
);
