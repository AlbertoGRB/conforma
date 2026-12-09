import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { arquivoDaExportacao } from "@/server/exportacao/servico";
import { ok } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

// GET não passa pela conta ativa: o dono baixa o que pediu mesmo com a conta em só leitura.
export const GET = definirRota(
  { papeis: ["dono"], limite: "exportacao_baixar", parametros },
  async ({ parametros: p }) => ok(await arquivoDaExportacao(p.id)),
);
