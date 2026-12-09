import { definirRota } from "@/server/definir-rota";
import { atualizarEntrada, obterEntrada } from "@/server/entrada/config";
import { ok } from "@/server/respostas";
import { atualizarEntradaEntrada } from "@/shared/contratos/v1-entrada";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await obterEntrada(ctx)),
);

export const PATCH = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: atualizarEntradaEntrada },
  async ({ ctx, corpo }) => ok(await atualizarEntrada(ctx, corpo)),
);
