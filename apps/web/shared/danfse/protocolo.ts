/** Mensagens entre a tela e o Web Worker do gerador de DANFSe. */

/** O que `deploy/danfse` grava em `public/danfse/manifesto.json`. Os nomes levam o SHA-256. */
export type ManifestoDoGerador = {
  /** danfse.<sha256>.wasm */
  wasm: string;
  /** SHA-256 do .wasm, conferido no Worker antes de instanciar. */
  wasmSha256: string;
  /** wasm_exec.<sha256 curto>.js */
  exec: string;
};

/** 0 = válida, 2 = cancelada: os valores que o gerador entende (VERSAO.json, campo `stc`). */
export type SituacaoParaOGerador = "valida" | "cancelada";

export type PedidoAoWorker = {
  tipo: "gerar";
  id: number;
  xml: string;
  situacao: SituacaoParaOGerador;
  wasmUrl: string;
  wasmSha256: string;
  execUrl: string;
};

export type RespostaDoWorker =
  { tipo: "pronto"; id: number; pdf: ArrayBuffer } | { tipo: "erro"; id: number; mensagem: string };
