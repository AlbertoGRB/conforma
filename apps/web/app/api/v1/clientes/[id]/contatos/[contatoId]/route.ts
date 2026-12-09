import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { ok, semConteudo } from "@/server/respostas";
import { atualizarContato, excluirContato } from "@/server/servicos/clientes";
import { atualizarContatoEntrada } from "@/shared/contratos/v1";

const parametros = z.strictObject({ id: z.uuid(), contatoId: z.uuid() });

export const PATCH = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", corpo: atualizarContatoEntrada, parametros },
  async ({ ctx, corpo, parametros: p }) =>
    ok(await atualizarContato(ctx, p.id, p.contatoId, corpo)),
);

export const DELETE = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", parametros },
  async ({ ctx, parametros: p }) => {
    await excluirContato(ctx, p.id, p.contatoId);
    return semConteudo();
  },
);
