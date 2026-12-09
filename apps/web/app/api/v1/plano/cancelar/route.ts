import { definirRota } from "@/server/definir-rota";
import { cancelar } from "@/server/plano/servico";
import { ok } from "@/server/respostas";
import { cancelarEntrada } from "@/shared/contratos/v1-plano";

export const POST = definirRota(
  { papeis: ["dono"], limite: "escrita", exigeContaAtiva: false, corpo: cancelarEntrada },
  async ({ ctx }) => ok(await cancelar(ctx)),
);
