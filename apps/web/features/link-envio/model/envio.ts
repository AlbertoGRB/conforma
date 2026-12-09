import { TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK } from "@/shared/contratos/v1-entrada";
import { formatarTamanho } from "@/shared/lib/tamanho-de-arquivo";

export function ehXmlOuZip(nome: string): boolean {
  return /\.(xml|zip)$/i.test(nome);
}

/** Junta o que a pessoa já escolheu com o que escolheu agora, sem repetir o mesmo arquivo. */
export function juntarArquivos(atuais: File[], novos: File[]): File[] {
  const mesmo = (a: File, b: File) =>
    a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
  const unicos = novos.filter((n) => !atuais.some((a) => mesmo(a, n)));
  return [...atuais, ...unicos];
}

/** Texto do problema com a escolha, ou null quando pode enviar. */
export function problemaDoEnvio(arquivos: File[]): string | null {
  if (arquivos.length === 0) return "Escolha pelo menos um arquivo.";
  if (arquivos.some((a) => !ehXmlOuZip(a.name))) {
    return "Só aceitamos arquivos .xml ou .zip. Tire os outros da lista.";
  }
  if (arquivos.some((a) => a.size === 0))
    return "Tem um arquivo vazio na lista. Tire-o para enviar.";
  const total = arquivos.reduce((soma, a) => soma + a.size, 0);
  if (total > TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK) {
    return `O envio aceita até ${formatarTamanho(TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK)} de cada vez. Mande em duas partes.`;
  }
  return null;
}
