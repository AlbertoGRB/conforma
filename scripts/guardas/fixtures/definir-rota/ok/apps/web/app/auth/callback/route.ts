import { definirRota } from "@/server/definir-rota";

export const GET = definirRota({ publica: true, regra: "entrar" }, async () => ({ dados: 1 }));
