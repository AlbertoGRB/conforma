/** Leva o navegador para a URL assinada (5 minutos) do ZIP. Separado para o teste poder trocar. */
export function abrirDownload(url: string): void {
  window.location.assign(url);
}
