import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { descartarQuarentena } from "@/server/entrada/quarentena";
import { semConteudo } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", parametros },
  async ({ ctx, parametros: p }) => {
    await descartarQuarentena(ctx, p.id);
    return semConteudo();
  },
);
