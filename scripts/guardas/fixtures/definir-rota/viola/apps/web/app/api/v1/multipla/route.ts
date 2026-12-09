import { definirRota } from "@/server/definir-rota";

export const GET = definirRota({ regra: "leitura" }, async () => ({ dados: 1 })),
  PUT = async () => new Response();
