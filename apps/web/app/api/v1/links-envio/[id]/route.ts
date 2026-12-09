import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { revogarLink } from "@/server/entrada/links";
import { semConteudo } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const DELETE = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", parametros },
  async ({ ctx, parametros: p }) => {
    await revogarLink(ctx, p.id);
    return semConteudo();
  },
);
