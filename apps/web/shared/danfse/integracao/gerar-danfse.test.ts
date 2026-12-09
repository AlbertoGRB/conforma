import { readFileSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Prova do passo 1 da spec 006: o gerador de DANFSe da Receita, compilado para WebAssembly,
// transforma uma NFS-e sintética em PDF e o CPF fictício do tomador some do texto quando o XML
// vai com a máscara. O `.wasm` não está no git: `pnpm danfse:build` (ou deploy/danfse/build.sh)
// gera em apps/web/public/danfse/. Sem o arquivo o teste é pulado; no CI, DANFSE_EXIGIR=1 faz
// o pulo virar falha.

const pasta = (relativo: string) => fileURLToPath(new URL(relativo, import.meta.url));
const caminhoWasm = process.env.DANFSE_WASM ?? pasta("../../../public/danfse/danfse.wasm");
const caminhoExec = process.env.DANFSE_WASM_EXEC ?? pasta("../../../public/danfse/wasm_exec.js");
const temWasm = existsSync(caminhoWasm) && existsSync(caminhoExec);
const exigir = process.env.DANFSE_EXIGIR === "1";

const CPF_FICTICIO = "12345678909";
const CPF_FORMATADO = "123.456.789-09";
const CPF_MASCARADO = "***456789**"; // 11 posições, como o CPF original
const xml = readFileSync(pasta("../fixtures/nfse-tomador-pf.xml"), "utf8");

type RespostaDoGerador = { pdf?: string; size?: number; error?: string };
type GeradorWasm = {
  ready: boolean;
  error: string;
  gerarPdf: (pedido: string) => RespostaDoGerador;
};

// Mascara só o necessário para a prova; a função de verdade (`mascararCpfDoXml`) nasce no passo 7.
function mascarar(entrada: string): string {
  return entrada.replace(/<CPF>(\d{3})(\d{6})(\d{2})<\/CPF>/g, `<CPF>***$2**</CPF>`);
}

async function carregarGerador(): Promise<GeradorWasm> {
  const exigirGo = createRequire(import.meta.url);
  exigirGo(caminhoExec); // define globalThis.Go
  const Go = (
    globalThis as unknown as {
      Go: new () => {
        importObject: WebAssembly.Imports;
        run(i: WebAssembly.Instance): Promise<void>;
      };
    }
  ).Go;
  const go = new Go();
  const { instance } = await WebAssembly.instantiate(readFileSync(caminhoWasm), go.importObject);
  void go.run(instance);
  return (globalThis as unknown as { danfseWasm: GeradorWasm }).danfseWasm;
}

// O gerador usa fontes padrão do PDF e texto literal em `(...) Tj`; sem biblioteca de PDF.
function textoDoPdf(pdf: Buffer): string {
  const bruto = pdf.toString("latin1");
  const partes: string[] = [];
  for (const fluxo of bruto.matchAll(/stream\r?\n/g)) {
    const inicio = (fluxo.index ?? 0) + fluxo[0].length;
    const fim = bruto.indexOf("endstream", inicio);
    let conteudo: string;
    try {
      conteudo = inflateSync(pdf.subarray(inicio, fim)).toString("latin1");
    } catch {
      continue;
    }
    for (const t of conteudo.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) {
      partes.push((t[1] ?? "").replace(/\\(.)/g, "$1"));
    }
  }
  return partes.join("\n");
}

function gerar(gerador: GeradorWasm, entrada: string): Buffer {
  const r = gerador.gerarPdf(JSON.stringify({ xml: entrada, stc: 0, canhoto: false }));
  expect(r.error).toBeUndefined();
  return Buffer.from(r.pdf ?? "", "base64");
}

describe("DANFSe em WebAssembly", () => {
  it("o arquivo do gerador existe quando o CI exige", () => {
    if (exigir) expect(temWasm).toBe(true);
  });

  describe.skipIf(!temWasm)("com o .wasm compilado", () => {
    it("expõe gerarPdf e devolve um PDF da NFS-e sintética", async () => {
      const gerador = await carregarGerador();
      expect(gerador.ready).toBe(true);
      const pdf = gerar(gerador, xml);
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      expect(textoDoPdf(pdf)).toContain("DANFSe");
    });

    it("controle: sem máscara o leitor de texto enxerga o CPF (o teste da máscara não passa vazio)", async () => {
      const texto = textoDoPdf(gerar(await carregarGerador(), xml));
      expect(texto).toContain(CPF_FORMATADO);
    });

    it("com o CPF mascarado o gerador aceita e o CPF original não aparece no PDF", async () => {
      const entrada = mascarar(xml);
      expect(entrada).toContain(`<CPF>${CPF_MASCARADO}</CPF>`);
      const texto = textoDoPdf(gerar(await carregarGerador(), entrada));
      expect(texto).not.toContain(CPF_FICTICIO);
      expect(texto).not.toContain(CPF_FORMATADO);
      expect(texto).not.toContain("123.456");
      expect(texto).toContain("***.456.789-**");
    });
  });
});
