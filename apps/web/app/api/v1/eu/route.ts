import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { euDaSessao } from "@/server/servicos/escritorio";

export const GET = definirRota({ semEscritorio: true, limite: "leitura" }, async () =>
  ok(await euDaSessao()),
);
