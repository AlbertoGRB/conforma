import type { MascararTelefone } from "./tipos.ts";

const BOLINHAS = "••••";

/** +5511987651234 vira +55 11 9••••-1234. Fora do Brasil só sobram o início do código e os 4 últimos. */
export const mascararTelefone: MascararTelefone = (e164) => {
  const digitos = e164.replace(/\D/g, "");
  const finais = digitos.slice(-4);
  if (digitos.startsWith("55") && digitos.length >= 12) {
    const ddd = digitos.slice(2, 4);
    const primeiro = digitos.slice(4, 5);
    return `+55 ${ddd} ${primeiro}${BOLINHAS}-${finais}`;
  }
  return `+${digitos.slice(0, 2)} ${BOLINHAS}-${finais}`;
};

/** joao@exemplo.com vira j•••@exemplo.com. */
export function mascararEmail(email: string): string {
  const [usuario = "", dominio = ""] = email.trim().toLowerCase().split("@");
  return `${usuario.slice(0, 1)}•••@${dominio}`;
}
