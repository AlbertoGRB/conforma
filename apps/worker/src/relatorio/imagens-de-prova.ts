import { deflateSync } from "node:zlib";
import { randomBytes } from "node:crypto";

// Imagens fictícias só para o spike e os testes: nenhum logo real.

const JPEG_PEQUENO_BASE64 =
  "/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAwADADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCAAtpAAAAAAAAAAAAAAAAD/9k=";

const TABELA_CRC = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

function crc32(dados: Buffer): number {
  let c = 0xffffffff;
  for (const byte of dados) c = (TABELA_CRC[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloco(tipo: string, dados: Buffer): Buffer {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

/** PNG RGB de ruído: quase não comprime, então o tamanho fica perto de `lado * lado * 3` bytes. */
export function pngDeRuido(lado: number): Buffer {
  const linhas = Buffer.alloc(lado * (lado * 3 + 1));
  for (let y = 0; y < lado; y += 1) {
    const inicio = y * (lado * 3 + 1);
    linhas[inicio] = 0;
    randomBytes(lado * 3).copy(linhas, inicio + 1);
  }
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(lado, 0);
  cabecalho.writeUInt32BE(lado, 4);
  cabecalho[8] = 8;
  cabecalho[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", cabecalho),
    bloco("IDAT", deflateSync(linhas, { level: 1 })),
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

/** JPEG válido de 48 por 48; com `bytesExtras` ganha comentários (COM) até chegar perto do tamanho pedido. */
export function jpegFicticio(bytesExtras = 0): Buffer {
  const base = Buffer.from(JPEG_PEQUENO_BASE64, "base64");
  if (bytesExtras <= 0) return base;
  const partes: Buffer[] = [base.subarray(0, 2)];
  let restante = bytesExtras;
  while (restante > 0) {
    const carga = Math.min(restante, 65_000);
    const cabecalho = Buffer.from([0xff, 0xfe, (carga + 2) >> 8, (carga + 2) & 0xff]);
    partes.push(cabecalho, randomBytes(carga));
    restante -= carga;
  }
  partes.push(base.subarray(2));
  return Buffer.concat(partes);
}
