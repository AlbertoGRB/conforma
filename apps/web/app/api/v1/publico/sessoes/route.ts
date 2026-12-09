import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { entrar } from "@/server/servicos/acesso";
import { entrarEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  { publica: true, limite: "entrar", corpo: entrarEntrada },
  async ({ corpo }) => ok(await entrar(corpo)),
);
