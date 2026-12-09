import type {
  ManifestoDoGerador,
  PedidoAoWorker,
  RespostaDoWorker,
  SituacaoParaOGerador,
} from "./protocolo";
import { conferirTamanhoDoXml } from "./tamanho-do-xml";

const PASTA = "/danfse/";

export type GeradorDeDanfse = {
  /** Devolve o PDF. O XML já deve ter passado por `mascararCpfDoXml`, quando for o caso. */
  gerar(xml: string, situacao: SituacaoParaOGerador): Promise<Uint8Array>;
  encerrar(): void;
};

async function lerManifesto(): Promise<ManifestoDoGerador> {
  const resposta = await fetch(`${PASTA}manifesto.json`, { cache: "no-store" });
  if (!resposta.ok) throw new Error("O gerador do DANFSe não está instalado neste ambiente.");
  const m = (await resposta.json()) as Partial<ManifestoDoGerador>;
  if (!m.wasm || !m.wasmSha256 || !m.exec) throw new Error("O gerador do DANFSe está incompleto.");
  return { wasm: m.wasm, wasmSha256: m.wasmSha256, exec: m.exec };
}

/**
 * Cria o Worker só agora, quando a pessoa pede o DANFSe: o .wasm nunca entra no carregamento da página.
 * O nome do arquivo leva o SHA-256, então o navegador pode guardá-lo por muito tempo.
 */
export function criarGeradorDeDanfse(): GeradorDeDanfse {
  let worker: Worker | null = null;
  let proximoId = 0;

  return {
    async gerar(xml, situacao) {
      conferirTamanhoDoXml(xml);
      const manifesto = await lerManifesto();
      worker ??= new Worker(new URL("./gerador.worker.ts", import.meta.url));
      const ativo = worker;
      const id = (proximoId += 1);
      return new Promise<Uint8Array>((resolver, rejeitar) => {
        const aoResponder = (evento: MessageEvent<RespostaDoWorker>) => {
          if (evento.data.id !== id) return;
          ativo.removeEventListener("message", aoResponder);
          if (evento.data.tipo === "pronto") resolver(new Uint8Array(evento.data.pdf));
          else rejeitar(new Error(evento.data.mensagem));
        };
        ativo.addEventListener("message", aoResponder);
        ativo.addEventListener("error", () => rejeitar(new Error("O gerador do DANFSe falhou.")), {
          once: true,
        });
        const pedido: PedidoAoWorker = {
          tipo: "gerar",
          id,
          xml,
          situacao,
          wasmUrl: `${PASTA}${manifesto.wasm}`,
          wasmSha256: manifesto.wasmSha256,
          execUrl: `${PASTA}${manifesto.exec}`,
        };
        ativo.postMessage(pedido);
      });
    },
    encerrar() {
      worker?.terminate();
      worker = null;
    },
  };
}
