// Dá aos arquivos do gerador de DANFSe um nome que leva o SHA-256 e grava o manifesto que a tela lê.
// Roda depois de build.sh (pnpm danfse:build). Entrada e saída: apps/web/public/danfse/ (fora do git).
//
//   danfse.wasm    -> danfse.<sha256 inteiro>.wasm
//   wasm_exec.js   -> wasm_exec.<8 primeiros do sha256>.js
//   manifesto.json -> { wasm, wasmSha256, exec }
//
// O nome com SHA-256 permite cache longo (immutable): se o conteúdo mudar, o nome muda.
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pasta = process.env.SAIDA ?? join(raiz, "apps", "web", "public", "danfse");

function sha256(caminho) {
  return createHash("sha256").update(readFileSync(caminho)).digest("hex");
}

const wasm = join(pasta, "danfse.wasm");
const exec = join(pasta, "wasm_exec.js");
if (!existsSync(wasm) || !existsSync(exec)) {
  console.error(
    `Faltam danfse.wasm e wasm_exec.js em ${pasta}. Rode deploy/danfse/build.sh antes.`,
  );
  process.exit(1);
}

// Cópias de uma versão anterior saem, para a pasta não acumular 28 MiB por build.
for (const nome of readdirSync(pasta)) {
  if (/^danfse\.[0-9a-f]{64}\.wasm$/.test(nome) || /^wasm_exec\.[0-9a-f]{8}\.js$/.test(nome)) {
    rmSync(join(pasta, nome));
  }
}

const shaWasm = sha256(wasm);
const nomeWasm = `danfse.${shaWasm}.wasm`;
const nomeExec = `wasm_exec.${sha256(exec).slice(0, 8)}.js`;
copyFileSync(wasm, join(pasta, nomeWasm));
copyFileSync(exec, join(pasta, nomeExec));
writeFileSync(
  join(pasta, "manifesto.json"),
  `${JSON.stringify({ wasm: nomeWasm, wasmSha256: shaWasm, exec: nomeExec }, null, 2)}\n`,
);
console.log(`${nomeWasm}\n${nomeExec}\nmanifesto.json`);
