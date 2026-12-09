import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { criado, ok } from "@/server/respostas";
import { criarContato, listarContatos } from "@/server/servicos/clientes";
import { contatoEntrada } from "@/shared/contratos/v1";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota({ limite: "leitura", parametros }, async ({ ctx, parametros: p }) =>
  ok(await listarContatos(ctx, p.id)),
);

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", corpo: contatoEntrada, parametros },
  async ({ ctx, corpo, parametros: p }) => criado(await criarContato(ctx, p.id, corpo)),
);
