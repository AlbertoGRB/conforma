import type { MascararChave } from "./tipos.ts";

export const mascararChave: MascararChave = (chave) => `…${chave.slice(-6)}`;
