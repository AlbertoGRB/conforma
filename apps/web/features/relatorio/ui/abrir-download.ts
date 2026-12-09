/** Leva o navegador para a URL assinada (60 s) do PDF. Separado para o teste poder trocar. */
export function abrirDownload(url: string): void {
  window.location.assign(url);
}
