import { definirRota } from "@/server/definir-rota";

export const GET = definirRota({ regra: "leitura" }, async () => ({ dados: 1 }));
export const POST = async () => Response.json({ dados: 2 });
