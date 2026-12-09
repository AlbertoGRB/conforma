import { definirRota } from "@/server/definir-rota";
import { assinar } from "@/server/plano/servico";
import { criado } from "@/server/respostas";
import { assinarEntrada } from "@/shared/contratos/v1-plano";

export const POST = definirRota(
  { papeis: ["dono"], limite: "escrita", exigeContaAtiva: false, corpo: assinarEntrada },
  async ({ ctx, corpo }) => criado(await assinar(ctx, corpo)),
);
