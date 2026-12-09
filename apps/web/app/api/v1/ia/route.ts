import { definirRota } from "@/server/definir-rota";
import { obterConfigIa, atualizarConfigIa } from "@/server/ia/servicos";
import { ok } from "@/server/respostas";
import { atualizarIaEntrada } from "@/shared/contratos/v1-ia";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await obterConfigIa(ctx)),
);

export const PATCH = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: atualizarIaEntrada },
  async ({ ctx, corpo }) => ok(await atualizarConfigIa(ctx, corpo)),
);
