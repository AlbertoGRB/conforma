/**
 * Quem já viu o tour, por pessoa e neste navegador. Só uma conveniência: sem o armazenamento
 * (janela anônima, site bloqueado) o convite volta a aparecer, e nada quebra.
 */
const EVENTO = "conforma:tour-visto";
const chave = (usuarioId: string) => `conforma:tour-visto:${usuarioId}`;

export function tourJaVisto(usuarioId: string): boolean {
  try {
    return window.localStorage.getItem(chave(usuarioId)) === "1";
  } catch {
    return false;
  }
}

export function marcarTourVisto(usuarioId: string): void {
  try {
    window.localStorage.setItem(chave(usuarioId), "1");
  } catch {
    // sem armazenamento, o convite só volta na próxima visita
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function assinarTourVisto(aoMudar: () => void): () => void {
  window.addEventListener(EVENTO, aoMudar);
  window.addEventListener("storage", aoMudar);
  return () => {
    window.removeEventListener(EVENTO, aoMudar);
    window.removeEventListener("storage", aoMudar);
  };
}

/** Os botões da casca abrem a ajuda e o tour por evento, como a busca (Ctrl+K). */
export const ABRIR_AJUDA = "conforma:ajuda";
export const ABRIR_TOUR = "conforma:tour";
