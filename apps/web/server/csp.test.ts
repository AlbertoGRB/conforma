import { describe, expect, it } from "vitest";
import { caminhoPublico, montarCsp } from "./csp";

describe("caminhoPublico", () => {
  it.each([
    "/ferramentas",
    "/ferramentas/",
    "/danfse/manifesto.json",
    "/danfse/danfse.0123abcd.wasm",
    "/danfse/wasm_exec.0123abcd.js",
    "/api/v1/publico/classificacoes",
    "/entrar",
  ])("%s abre sem sessão", (caminho) => {
    expect(caminhoPublico(caminho)).toBe(true);
  });

  it.each(["/painel", "/clientes", "/ferramentasx", "/danfsex/a.wasm", "/notas/abc", "/"])(
    "%s continua exigindo sessão",
    (caminho) => {
      expect(caminhoPublico(caminho)).toBe(false);
    },
  );
});

describe("montarCsp para o DANFSe no navegador", () => {
  const csp = montarCsp("abc", { desenvolvimento: false });

  it("deixa o gerador rodar num Worker do próprio site e o PDF aparecer num quadro blob:", () => {
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("frame-src https://challenges.cloudflare.com blob:");
    expect(csp).toContain("'wasm-unsafe-eval'");
  });

  it("não deixa o XML sair: a página só se conecta ao próprio site", () => {
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toMatch(/connect-src[^;]*https?:/);
  });
});
