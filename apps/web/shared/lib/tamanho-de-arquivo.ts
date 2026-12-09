const MB = 1024 * 1024;

export function formatarTamanho(bytes: number): string {
  if (bytes >= MB) {
    return `${(bytes / MB).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024).toLocaleString("pt-BR")} KB`;
  return `${bytes} bytes`;
}
