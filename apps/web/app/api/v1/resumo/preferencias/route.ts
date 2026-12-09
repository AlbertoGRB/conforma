import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { preferenciaDoResumo, salvarPreferenciaDoResumo } from "@/server/resumo/servico";
import { salvarPreferenciaDoResumoEntrada } from "@/shared/contratos/v1-resumo";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await preferenciaDoResumo(ctx)),
);

export const PUT = definirRota(
  { limite: "escrita", corpo: salvarPreferenciaDoResumoEntrada },
  async ({ ctx, corpo }) => ok(await salvarPreferenciaDoResumo(ctx, corpo)),
);
