import { definirRota } from "@/server/definir-rota";

export const GET = definirRota({ regra: "leitura" }, async () => ({ dados: [] }));
export const POST = definirRota({ regra: "escrita" }, async () => ({ dados: 1 }));
