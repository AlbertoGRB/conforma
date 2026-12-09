import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { resumoDeHoje } from "@/server/resumo/servico";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await resumoDeHoje(ctx)),
);
