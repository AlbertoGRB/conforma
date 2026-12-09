import { definirRota } from "@/server/definir-rota";
import { usoDaIa } from "@/server/ia/servicos";
import { ok } from "@/server/respostas";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) => ok(await usoDaIa(ctx)));
