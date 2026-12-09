import { telefoneE164 } from "@/shared/contratos/v1-resumo";

export const CHAVES_DO_RESUMO = {
  todas: ["resumo"] as const,
  hoje: ["resumo", "hoje"] as const,
  preferencias: ["resumo", "preferencias"] as const,
};

/** `2026-12-03` → `3 de dezembro`, sem passar pelo fuso do navegador. */
export function diaPorExtenso(dia: string): string {
  const [, mes, d] = dia.split("-").map(Number);
  const meses = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  return `${d} de ${meses[(mes ?? 1) - 1]}`;
}

/** O número digitado com ou sem máscara vira E.164 (`+55…`); sem DDI, vale o do Brasil. */
export function telefoneParaE164(digitado: string): string {
  const digitos = digitado.replace(/\D/g, "");
  if (digitos === "") return "";
  return digitado.trim().startsWith("+") ? `+${digitos}` : `+55${digitos}`;
}

export type ResultadoDaConferencia = { ok: true; valor: string } | { ok: false; erro: string };

/** O número que a pessoa digitou, já em E.164, ou o que corrigir. */
export function conferirTelefone(digitado: string): ResultadoDaConferencia {
  const telefone = telefoneParaE164(digitado);
  if (telefoneE164.safeParse(telefone).success) return { ok: true, valor: telefone };
  return { ok: false, erro: "Digite o seu número com DDD, por exemplo (31) 99999-0000." };
}

/** O código do WhatsApp: seis dígitos, com ou sem espaço. */
export function conferirCodigo(digitado: string): ResultadoDaConferencia {
  const codigo = digitado.replace(/\s/g, "");
  if (/^\d{6}$/.test(codigo)) return { ok: true, valor: codigo };
  return { ok: false, erro: "Digite os 6 dígitos que chegaram no WhatsApp." };
}
