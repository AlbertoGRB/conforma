import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ClienteDoBanco } from "../base.ts";
import { ErroTemporario } from "../fila.ts";
import type { ArmazenamentoDoWorker, ArquivoDoLote } from "./portas.ts";

const POR_PAGINA = 1000;

/** Storage privado pelo cliente com service_role. Falha de rede ou do Storage é passageira. */
export function criarArmazenamentoDoWorker(banco: ClienteDoBanco): ArmazenamentoDoWorker {
  const passageiro = () => new ErroTemporario("armazenamento indisponível", 30);

  async function listarPasta(balde: string, pasta: string, saida: ArquivoDoLote[]): Promise<void> {
    for (let deslocamento = 0; ; deslocamento += POR_PAGINA) {
      const { data, error } = await banco.storage.from(balde).list(pasta, {
        limit: POR_PAGINA,
        offset: deslocamento,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw passageiro();
      for (const item of data ?? []) {
        const caminho = pasta ? `${pasta}/${item.name}` : item.name;
        // pasta não tem id; arquivo tem
        if (item.id === null) await listarPasta(balde, caminho, saida);
        else saida.push({ caminho, tamanho: Number(item.metadata?.["size"] ?? 0) });
      }
      if ((data ?? []).length < POR_PAGINA) return;
    }
  }

  return {
    async listar(balde, prefixo) {
      const saida: ArquivoDoLote[] = [];
      await listarPasta(balde, prefixo.replace(/\/+$/, ""), saida);
      return saida;
    },

    async baixarParaArquivo(balde, caminho, destino) {
      const { data, error } = await banco.storage.from(balde).createSignedUrl(caminho, 120);
      if (error || !data) throw passageiro();
      const resposta = await fetch(data.signedUrl).catch(() => null);
      if (!resposta?.ok || !resposta.body) throw passageiro();
      await pipeline(Readable.fromWeb(resposta.body as never), createWriteStream(destino));
    },

    async ler(balde, caminho) {
      const { data, error } = await banco.storage.from(balde).download(caminho);
      if (error || !data) throw passageiro();
      return new Uint8Array(await data.arrayBuffer());
    },

    async guardar(balde, caminho, conteudo, tipo) {
      const { error } = await banco.storage
        .from(balde)
        .upload(caminho, conteudo, { contentType: tipo, upsert: true });
      if (error) throw passageiro();
    },

    async remover(balde, caminhos) {
      for (let i = 0; i < caminhos.length; i += POR_PAGINA) {
        const { error } = await banco.storage.from(balde).remove(caminhos.slice(i, i + POR_PAGINA));
        if (error) throw passageiro();
      }
    },
  };
}
