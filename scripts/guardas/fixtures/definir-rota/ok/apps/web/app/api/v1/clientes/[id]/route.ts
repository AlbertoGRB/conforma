import { definirRota } from "@/server/definir-rota";

export const PATCH = definirRota(
  { regra: "escrita" },
  async () => ({ dados: 1 }),
);
export const DELETE = definirRota({ regra: "escrita" }, async () => ({ dados: 1 }));
