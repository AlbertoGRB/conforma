import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { urlDoPdf } from "@/server/relatorio/servico";
import { ok } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

// Exportação liberada com a conta em só leitura: GET não passa pela conta ativa.
export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "relatorio_baixar", parametros },
  async ({ parametros: p }) => ok(await urlDoPdf(p.id)),
);
