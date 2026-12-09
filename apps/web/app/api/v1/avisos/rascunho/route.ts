import { definirRota } from "@/server/definir-rota";
import { rascunharAviso } from "@/server/aviso/servico";
import { ok } from "@/server/respostas";
import { rascunhoDoAvisoEntrada } from "@/shared/contratos/v1-aviso";

export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: ["escrita", "rascunho_de_aviso"],
    corpo: rascunhoDoAvisoEntrada,
  },
  async ({ ctx, corpo }) => ok(await rascunharAviso(ctx, corpo)),
);
