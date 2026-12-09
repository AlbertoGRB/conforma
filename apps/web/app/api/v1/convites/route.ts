import { definirRota } from "@/server/definir-rota";
import { criado } from "@/server/respostas";
import { convidar } from "@/server/servicos/equipe";
import { convidarEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  { papeis: ["dono"], limite: ["escrita", "convite"], corpo: convidarEntrada },
  async ({ ctx, corpo }) => criado(await convidar(ctx, corpo)),
);
