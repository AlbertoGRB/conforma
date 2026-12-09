import type { TipoEnviavel } from "../model/arquivos";

/**
 * Manda o arquivo direto para a URL assinada do Storage. Usa XMLHttpRequest porque o fetch
 * não informa o andamento do envio. O corpo é multipart, como o cliente oficial do Supabase faz.
 */
export function enviarParaOArmazenamento(
  url: string,
  arquivo: File,
  tipo: TipoEnviavel,
  aoProgredir: (bytesEnviados: number) => void,
  sinal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const pedido = new XMLHttpRequest();
    pedido.open("PUT", url);
    pedido.upload.onprogress = (e) => aoProgredir(e.loaded);
    pedido.onload = () => {
      if (pedido.status >= 200 && pedido.status < 300) {
        aoProgredir(arquivo.size);
        resolve();
      } else {
        reject(new Error(`armazenamento respondeu ${pedido.status}`));
      }
    };
    pedido.onerror = () => reject(new Error("falha de rede no envio"));
    pedido.onabort = () => reject(new Error("envio cancelado"));
    sinal?.addEventListener("abort", () => pedido.abort(), { once: true });

    // O tipo vem do contrato, não do navegador: a URL só aceita application/zip ou text/xml.
    const formulario = new FormData();
    formulario.append("cacheControl", "3600");
    formulario.append("", new File([arquivo], arquivo.name, { type: tipo }));
    pedido.send(formulario);
  });
}
