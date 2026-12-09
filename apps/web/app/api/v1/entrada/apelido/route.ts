import { definirRota } from "@/server/definir-rota";
import { trocarApelido } from "@/server/entrada/config";
import { ok } from "@/server/respostas";
import { trocarApelidoEntrada } from "@/shared/contratos/v1-entrada";

export const POST = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: trocarApelidoEntrada },
  async ({ ctx, corpo }) => ok(await trocarApelido(ctx, corpo)),
);
