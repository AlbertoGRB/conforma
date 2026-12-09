import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Só amostras sintéticas ou oficiais da Receita, que ficam em prova-motor/amostras. */
export function lerAmostra(pasta: "oficiais" | "sinteticas", arquivo: string): string {
  const caminho = new URL(
    `../../../../../prova-motor/amostras/${pasta}/${arquivo}`,
    import.meta.url,
  );
  return readFileSync(fileURLToPath(caminho), "utf8");
}

/** Dá a uma amostra uma chave e um número novos, para montar lotes sem nota repetida. */
export function renumerarNfe(xml: string, sequencia: number): string {
  const chave = `3526110000000000019955001${String(sequencia).padStart(9, "0")}1${String(sequencia % 1e8).padStart(8, "0")}0`;
  return xml
    .replace(/Id="NFe\d{44}"/, `Id="NFe${chave}"`)
    .replace(/<nNF>\d+<\/nNF>/, `<nNF>${sequencia}</nNF>`);
}

export function renumerarNfse(xml: string, sequencia: number): string {
  const chave = `41137002111111110001110000000000${String(sequencia).padStart(8, "0")}2601${String(sequencia % 1e9).padStart(9, "0")}`;
  return xml
    .replace(/Id="NFS\d{50}"/, `Id="NFS${chave.padEnd(50, "0").slice(0, 50)}"`)
    .replace(/<nNFSe>\d+<\/nNFSe>/, `<nNFSe>${sequencia}</nNFSe>`);
}
