import { createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Transform, type Readable } from "node:stream";
import * as yauzl from "yauzl";

/** Limites da spec 003 ao abrir um ZIP. */
export const LIMITES_DO_ZIP = {
  entradas: 5000,
  descompactadoEmBytes: 500 * 1024 * 1024,
  razao: 100,
  xmlEmBytes: 5 * 1024 * 1024,
  /** Um ZIP dentro de outro ZIP; o terceiro nível já é recusado. */
  niveis: 1,
  zipInternoEmBytes: 100 * 1024 * 1024,
} as const;

/** O lote inteiro falha com este código; o texto nunca leva nome de arquivo nem conteúdo. */
export class ErroDoLote extends Error {
  readonly codigo: string;
  constructor(codigo: string) {
    super(codigo);
    this.name = "ErroDoLote";
    this.codigo = codigo;
  }
}

export type OrcamentoDoZip = { entradas: number; descompactado: number };
export const novoOrcamento = (): OrcamentoDoZip => ({ entradas: 0, descompactado: 0 });

export type ArquivoDoZip =
  | { tipo: "xml"; nome: string; bytes: Uint8Array }
  | { tipo: "xml_grande"; nome: string }
  /** PDF, imagem e tudo o que não é XML nem ZIP. */
  | { tipo: "outro"; nome: string };

type Visitante = (arquivo: ArquivoDoZip) => Promise<void>;
type Opcoes = {
  nivel: number;
  orcamento: OrcamentoDoZip;
  /** Onde gravar um ZIP interno antes de abrir; devolve o caminho do arquivo temporário. */
  temporario: () => string;
  visitar: Visitante;
  /** Lança `ErroDoLote("tempo_esgotado")` quando o prazo do lote acabou. */
  conferirPrazo: () => void;
};

const abrir = (caminho: string) =>
  new Promise<yauzl.ZipFile>((ok, falha) =>
    yauzl.open(
      caminho,
      { lazyEntries: true, autoClose: false, validateEntrySizes: true, decodeStrings: true },
      (erro, zip) => (erro || !zip ? falha(erro ?? new Error("zip")) : ok(zip)),
    ),
  );

function lerCabecalhos(zip: yauzl.ZipFile): Promise<yauzl.Entry[]> {
  return new Promise((ok, falha) => {
    const entradas: yauzl.Entry[] = [];
    zip.on("entry", (entrada: yauzl.Entry) => {
      entradas.push(entrada);
      zip.readEntry();
    });
    zip.once("end", () => ok(entradas));
    zip.once("error", falha);
    zip.readEntry();
  });
}

const abrirFluxo = (zip: yauzl.ZipFile, entrada: yauzl.Entry) =>
  new Promise<Readable>((ok, falha) =>
    zip.openReadStream(entrada, (erro, fluxo) =>
      erro || !fluxo ? falha(erro ?? new Error("zip")) : ok(fluxo),
    ),
  );

/** Lê o fluxo até o fim e para no limite, mesmo que o cabeçalho do ZIP tenha mentido. */
async function lerAteOLimite(fluxo: Readable, limite: number): Promise<Uint8Array | null> {
  const partes: Buffer[] = [];
  let total = 0;
  for await (const parte of fluxo) {
    total += (parte as Buffer).byteLength;
    if (total > limite) {
      fluxo.destroy();
      return null;
    }
    partes.push(parte as Buffer);
  }
  return Buffer.concat(partes);
}

const nomeBase = (nome: string) => nome.replace(/\\/g, "/").split("/").pop() ?? "";
const ruido = (nome: string) =>
  nome.startsWith("__MACOSX/") || /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(nomeBase(nome));

/**
 * Abre o ZIP com os limites da spec e entrega cada arquivo a `visitar`, um de cada vez. Os limites
 * valem sobre os cabeçalhos antes de descompactar qualquer coisa; `validateEntrySizes` faz o yauzl
 * recusar a entrada cujo conteúdo real não bate com o cabeçalho.
 */
export async function percorrerZip(caminho: string, opcoes: Opcoes): Promise<void> {
  let zip: yauzl.ZipFile;
  try {
    zip = await abrir(caminho);
  } catch {
    throw new ErroDoLote("zip_invalido");
  }
  try {
    if (opcoes.orcamento.entradas + zip.entryCount > LIMITES_DO_ZIP.entradas) {
      throw new ErroDoLote("zip_entradas");
    }
    let entradas: yauzl.Entry[];
    try {
      entradas = await lerCabecalhos(zip);
    } catch {
      throw new ErroDoLote("zip_invalido");
    }
    opcoes.orcamento.entradas += entradas.length;

    const arquivos = entradas.filter((e) => !e.fileName.endsWith("/") && !ruido(e.fileName));
    const descompactado = arquivos.reduce((soma, e) => soma + e.uncompressedSize, 0);
    opcoes.orcamento.descompactado += descompactado;
    if (opcoes.orcamento.descompactado > LIMITES_DO_ZIP.descompactadoEmBytes) {
      throw new ErroDoLote("zip_tamanho");
    }
    const tamanhoDoZip = (await stat(caminho)).size;
    if (descompactado > 0 && descompactado / Math.max(tamanhoDoZip, 1) > LIMITES_DO_ZIP.razao) {
      throw new ErroDoLote("zip_razao");
    }
    for (const e of arquivos) {
      const grande = e.uncompressedSize > 1024 * 1024;
      if (grande && e.uncompressedSize / Math.max(e.compressedSize, 1) > LIMITES_DO_ZIP.razao) {
        throw new ErroDoLote("zip_razao");
      }
    }

    for (const entrada of arquivos) {
      opcoes.conferirPrazo();
      const nome = nomeBase(entrada.fileName);
      const sufixo = /\.(xml|zip)$/i.exec(nome)?.[1]?.toLowerCase();

      if (sufixo === "zip") {
        if (opcoes.nivel >= LIMITES_DO_ZIP.niveis) throw new ErroDoLote("zip_aninhado");
        if (entrada.uncompressedSize > LIMITES_DO_ZIP.zipInternoEmBytes) {
          throw new ErroDoLote("zip_tamanho");
        }
        const destino = opcoes.temporario();
        const fluxo = await abrirFluxo(zip, entrada);
        let gravados = 0;
        const medidor = new Transform({
          transform(parte: Buffer, _codificacao, ok) {
            gravados += parte.byteLength;
            if (gravados > LIMITES_DO_ZIP.zipInternoEmBytes) {
              ok(new ErroDoLote("zip_tamanho"));
            } else {
              ok(null, parte);
            }
          },
        });
        try {
          await pipeline(fluxo, medidor, createWriteStream(destino));
        } catch (erro) {
          if (erro instanceof ErroDoLote) throw erro;
          throw new ErroDoLote("zip_invalido");
        }
        await percorrerZip(destino, { ...opcoes, nivel: opcoes.nivel + 1 });
        continue;
      }

      if (sufixo !== "xml" || entrada.isEncrypted()) {
        await opcoes.visitar({ tipo: "outro", nome });
        continue;
      }
      if (entrada.uncompressedSize > LIMITES_DO_ZIP.xmlEmBytes) {
        await opcoes.visitar({ tipo: "xml_grande", nome });
        continue;
      }
      let bytes: Uint8Array | null;
      try {
        bytes = await lerAteOLimite(await abrirFluxo(zip, entrada), LIMITES_DO_ZIP.xmlEmBytes);
      } catch {
        // entrada corrompida: só este arquivo vai para a quarentena, o resto do ZIP segue
        await opcoes.visitar({ tipo: "outro", nome });
        continue;
      }
      await opcoes.visitar(bytes ? { tipo: "xml", nome, bytes } : { tipo: "xml_grande", nome });
    }
  } finally {
    zip.close();
  }
}
