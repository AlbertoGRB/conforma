import { definirRota } from "@/server/definir-rota";

export const dynamic = "force-dynamic";
export const GET = definirRota({ regra: "leitura" }, async () => ({ dados: 1 }));
