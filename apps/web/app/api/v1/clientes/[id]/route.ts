import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { ok, semConteudo } from "@/server/respostas";
import { atualizarCliente, excluirCliente, obterCliente } from "@/server/servicos/clientes";
import { atualizarClienteEntrada } from "@/shared/contratos/v1";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota({ limite: "leitura", parametros }, async ({ ctx, parametros: p }) =>
  ok(await obterCliente(ctx, p.id)),
);

export const PATCH = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", corpo: atualizarClienteEntrada, parametros },
  async ({ ctx, corpo, parametros: p }) => ok(await atualizarCliente(ctx, p.id, corpo)),
);

export const DELETE = definirRota(
  { papeis: ["dono"], limite: "escrita", parametros },
  async ({ ctx, parametros: p }) => {
    await excluirCliente(ctx, p.id);
    return semConteudo();
  },
);
