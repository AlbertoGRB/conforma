import { definirRota } from "@/server/definir-rota";
import { criado } from "@/server/respostas";
import { criarConta } from "@/server/servicos/acesso";
import { criarContaEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  { publica: true, limite: "criar_conta", corpo: criarContaEntrada },
  async ({ ip, corpo }) => criado(await criarConta(ip, corpo)),
);
