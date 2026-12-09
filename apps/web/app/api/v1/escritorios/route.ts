import { definirRota } from "@/server/definir-rota";
import { criado } from "@/server/respostas";
import { criarEscritorio } from "@/server/servicos/escritorio";
import { criarEscritorioEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  { semEscritorio: true, limite: "escrita", corpo: criarEscritorioEntrada },
  async ({ ctx, corpo }) => criado(await criarEscritorio(ctx, corpo)),
);
