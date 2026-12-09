import { definirRota } from "./falso";

export const GET = definirRota({ regra: "leitura" }, async () => ({ dados: 1 }));
