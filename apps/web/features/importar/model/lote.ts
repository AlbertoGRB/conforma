import type { Lote, SituacaoLote } from "@/shared/contratos/v1-entrada";

export const CHAVES_DOS_LOTES = {
  todos: ["lotes"] as const,
  lista: (pagina: number) => ["lotes", "lista", pagina] as const,
  um: (id: string) => ["lotes", "detalhe", id] as const,
};

export const ROTULO_DA_SITUACAO: Record<SituacaoLote, string> = {
  aguardando_envio: "Aguardando o envio",
  na_fila: "Na fila",
  lendo: "Lendo as notas",
  concluido: "Concluído",
  falhou: "Falhou",
};

export function loteEncerrado(situacao: SituacaoLote): boolean {
  return situacao === "concluido" || situacao === "falhou";
}

/** "2 min 40 s", "45 s" ou null quando o lote não terminou. */
export function duracaoDoLote(lote: Pick<Lote, "criadoEm" | "concluidoEm">): string | null {
  if (!lote.concluidoEm) return null;
  const segundos = Math.max(
    0,
    Math.round((Date.parse(lote.concluidoEm) - Date.parse(lote.criadoEm)) / 1000),
  );
  if (segundos < 60) return `${segundos} s`;
  const minutos = Math.floor(segundos / 60);
  const resto = segundos % 60;
  return resto === 0 ? `${minutos} min` : `${minutos} min ${resto} s`;
}

/** dd/MM/yyyy HH:mm no fuso do escritório. */
export function dataEHora(texto: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(texto));
  const campo = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${campo("day")}/${campo("month")}/${campo("year")} ${campo("hour")}:${campo("minute")}`;
}
