import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { atualizarEscritorio, obterEscritorio } from "@/server/servicos/escritorio";
import { atualizarEscritorioEntrada } from "@/shared/contratos/v1";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await obterEscritorio(ctx)),
);

export const PATCH = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: atualizarEscritorioEntrada },
  async ({ ctx, corpo }) => ok(await atualizarEscritorio(ctx, corpo)),
);
