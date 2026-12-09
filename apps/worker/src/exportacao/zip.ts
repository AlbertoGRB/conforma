import { PassThrough, Readable, Transform } from "node:stream";
import { ZipFile } from "yazl";

export type ArquivoDoZip = {
  nome: string;
  /** Só é chamado quando chega a vez do arquivo: no máximo uma consulta aberta por vez. */
  conteudo: () => AsyncIterable<string>;
};

export type ZipEmFluxo = {
  fluxo: Readable;
  /** Bytes que já passaram; o total só vale depois de o fluxo terminar. */
  bytes: () => number;
};

/**
 * ZIP em fluxo: cada arquivo é escrito conforme as páginas chegam, sem juntar nada na memória.
 * Erro de um arquivo derruba o fluxo inteiro (o `yazl` sozinho ficaria esperando para sempre).
 */
export function montarZip(arquivos: readonly ArquivoDoZip[]): ZipEmFluxo {
  const zip = new ZipFile();
  const saida = new PassThrough();
  let total = 0;
  const contador = new Transform({
    transform(pedaco: Buffer, _codificacao, pronto) {
      total += pedaco.length;
      pronto(null, pedaco);
    },
  });
  contador.on("error", (erro) => saida.destroy(erro));
  saida.on("error", (erro) => contador.destroy(erro));
  zip.on("error", (erro) => saida.destroy(erro));
  zip.outputStream.pipe(saida).pipe(contador);

  for (const arquivo of arquivos) {
    zip.addReadStreamLazy(arquivo.nome, (entregar) => {
      const origem = Readable.from(arquivo.conteudo(), { objectMode: false });
      origem.on("error", (erro) => saida.destroy(erro));
      entregar(null, origem);
    });
  }
  zip.end();
  return { fluxo: contador, bytes: () => total };
}
