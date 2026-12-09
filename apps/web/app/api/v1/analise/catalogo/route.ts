import { definirRota } from "@/server/definir-rota";
import { catalogo } from "@/server/analise/servico";
import { ok } from "@/server/respostas";

export const GET = definirRota({ limite: "leitura" }, async () => ok(catalogo()));
