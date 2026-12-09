/**
 * Web Worker do gerador de DANFSe da Receita (Go compilado para WebAssembly, ~28 MiB).
 * Só nasce quando a pessoa pede o DANFSe. Confere o SHA-256 do .wasm antes de instanciar.
 * Nunca registra nem devolve o conteúdo do XML em mensagem de erro.
 */
import type { PedidoAoWorker, RespostaDoWorker } from "./protocolo";

type GeradorWasm = {
  ready: boolean;
  gerarPdf: (pedido: string) => { pdf?: string; size?: number; error?: string };
};
type Escopo = {
  Go?: new () => { importObject: WebAssembly.Imports; run(i: WebAssembly.Instance): Promise<void> };
  danfseWasm?: GeradorWasm;
  postMessage(mensagem: RespostaDoWorker, transferir?: Transferable[]): void;
  onmessage: ((evento: MessageEvent<PedidoAoWorker>) => void) | null;
};
const escopo = self as unknown as Escopo;

let carregado: { chave: string; gerador: Promise<GeradorWasm> } | null = null;

function hexa(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function carregar(pedido: PedidoAoWorker): Promise<GeradorWasm> {
  // wasm_exec.js define globalThis.Go. Import dinâmico funciona em Worker clássico e em módulo.
  await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ pedido.execUrl);
  const resposta = await fetch(pedido.wasmUrl, { credentials: "same-origin" });
  if (!resposta.ok) throw new Error("Não deu para baixar o gerador do DANFSe.");
  const bytes = await resposta.arrayBuffer();
  const sha = hexa(await crypto.subtle.digest("SHA-256", bytes));
  if (sha !== pedido.wasmSha256) throw new Error("O gerador do DANFSe não confere com o esperado.");
  if (!escopo.Go) throw new Error("O gerador do DANFSe não carregou.");
  const go = new escopo.Go();
  const { instance } = await WebAssembly.instantiate(bytes, go.importObject);
  void go.run(instance);
  const gerador = escopo.danfseWasm;
  if (!gerador?.ready) throw new Error("O gerador do DANFSe não ficou pronto.");
  return gerador;
}

escopo.onmessage = async (evento) => {
  const pedido = evento.data;
  if (pedido.tipo !== "gerar") return;
  try {
    const chave = `${pedido.wasmUrl}|${pedido.wasmSha256}`;
    if (carregado?.chave !== chave) carregado = { chave, gerador: carregar(pedido) };
    let gerador: GeradorWasm;
    try {
      gerador = await carregado.gerador;
    } catch (erro) {
      carregado = null;
      throw erro;
    }
    const resultado = gerador.gerarPdf(
      JSON.stringify({
        xml: pedido.xml,
        stc: pedido.situacao === "cancelada" ? 2 : 0,
        canhoto: false,
      }),
    );
    if (resultado.error || !resultado.pdf)
      throw new Error("O gerador não conseguiu montar o DANFSe.");
    const binario = atob(resultado.pdf);
    const pdf = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i += 1) pdf[i] = binario.charCodeAt(i);
    escopo.postMessage({ tipo: "pronto", id: pedido.id, pdf: pdf.buffer }, [pdf.buffer]);
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "Não deu para gerar o DANFSe.";
    escopo.postMessage({ tipo: "erro", id: pedido.id, mensagem });
  }
};
