const FUSO = "America/Sao_Paulo";

/** dd/MM/yyyy. Data sem hora ("2026-01-05") não passa por fuso para não andar um dia. */
export function formatarData(texto: string): string {
  const soData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (soData) return `${soData[3]}/${soData[2]}/${soData[1]}`;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(texto));
}

/** dd/MM/yyyy HH:mm no fuso de São Paulo. */
export function formatarDataHora(texto: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(texto));
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${valor("day")}/${valor("month")}/${valor("year")} ${valor("hour")}:${valor("minute")}`;
}

export function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const letras = partes.length === 1 ? partes[0]!.slice(0, 1) : partes[0]![0]! + partes[1]![0]!;
  return letras.toUpperCase();
}

/** Aceita "(11) 91234-5678" e "+55 11 91234-5678"; o contrato guarda E.164. */
export function telefoneParaE164(texto: string): string | undefined {
  const digitos = texto.replace(/\D/g, "");
  if (!digitos) return undefined;
  if (texto.trim().startsWith("+")) return `+${digitos}`;
  if (digitos.startsWith("55") && digitos.length >= 12) return `+${digitos}`;
  return `+55${digitos}`;
}

export function formatarTelefone(e164: string): string {
  const brasil = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(e164);
  if (!brasil) return e164;
  return `(${brasil[1]}) ${brasil[2]}-${brasil[3]}`;
}
