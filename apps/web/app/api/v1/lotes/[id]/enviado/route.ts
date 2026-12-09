import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { marcarLoteEnviado } from "@/server/entrada/lotes";
import { aceito } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", parametros },
  async ({ ctx, idRequisicao, parametros: p }) =>
    aceito(await marcarLoteEnviado(ctx, p.id, idRequisicao)),
);
