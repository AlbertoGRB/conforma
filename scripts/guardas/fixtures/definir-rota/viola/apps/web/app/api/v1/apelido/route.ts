import { semProtecao as definirRota } from "@/server/definir-rota";

export const GET = definirRota({ regra: "leitura" }, async () => ({ dados: 1 }));
