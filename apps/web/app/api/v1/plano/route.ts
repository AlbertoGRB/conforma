import { definirRota } from "@/server/definir-rota";
import { obterPainel, trocarPlano } from "@/server/plano/servico";
import { ok } from "@/server/respostas";
import { trocarPlanoEntrada } from "@/shared/contratos/v1-plano";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await obterPainel(ctx)),
);

export const PATCH = definirRota(
  { papeis: ["dono"], limite: "escrita", exigeContaAtiva: false, corpo: trocarPlanoEntrada },
  async ({ ctx, corpo }) => ok(await trocarPlano(ctx, corpo)),
);
