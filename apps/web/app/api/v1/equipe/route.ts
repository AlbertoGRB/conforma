import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { listarEquipe } from "@/server/servicos/equipe";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await listarEquipe(ctx)),
);
