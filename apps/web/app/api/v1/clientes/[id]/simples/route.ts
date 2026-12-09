import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { lerSimples, salvarSimples } from "@/server/analise/servico";
import { ok } from "@/server/respostas";
import { salvarSimplesEntrada } from "@/shared/contratos/v1-analise";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota({ limite: "leitura", parametros }, async ({ ctx, parametros: p }) =>
  ok(await lerSimples(ctx, p.id)),
);

export const PUT = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", corpo: salvarSimplesEntrada, parametros },
  async ({ ctx, corpo, parametros: p }) => ok(await salvarSimples(ctx, p.id, corpo)),
);
