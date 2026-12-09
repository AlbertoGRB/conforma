import { definirRota } from "@/server/definir-rota";
import { criado } from "@/server/respostas";
import { criarContaPeloConvite } from "@/server/servicos/equipe";
import { criarContaPeloConviteEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  { publica: true, limite: "conta_pelo_convite", corpo: criarContaPeloConviteEntrada },
  async ({ corpo }) => criado(await criarContaPeloConvite(corpo)),
);
