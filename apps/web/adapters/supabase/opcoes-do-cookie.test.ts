import { afterEach, describe, expect, it, vi } from "vitest";
import { opcoesDoCookie } from "./opcoes-do-cookie";
import { caminhoPublico, montarCsp } from "@/server/csp";

afterEach(() => vi.unstubAllEnvs());

describe("cookie da sessão", () => {
  it("sai sempre httpOnly, sameSite lax e path /, e secure em produção", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(opcoesDoCookie()).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    vi.stubEnv("NODE_ENV", "development");
    expect(opcoesDoCookie()).toMatchObject({ httpOnly: true, secure: false, sameSite: "lax" });
  });
});

describe("CSP e áreas públicas", () => {
  it("libera o Turnstile em script-src e frame-src e proíbe frame-ancestors", () => {
    const csp = montarCsp("abc", { desenvolvimento: false });
    expect(csp).toContain(
      "script-src 'self' 'nonce-abc' 'strict-dynamic' https://challenges.cloudflare.com",
    );
    expect(csp).toContain("frame-src https://challenges.cloudflare.com");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("libera WebAssembly, o Web Worker do gerador e o PDF em blob:, na forma mais estreita", () => {
    const csp = montarCsp("abc", { desenvolvimento: false });
    const diretiva = (nome: string) =>
      csp
        .split("; ")
        .find((d) => d.startsWith(`${nome} `))
        ?.split(" ")
        .slice(1);
    expect(diretiva("script-src")).toContain("'wasm-unsafe-eval'");
    expect(diretiva("worker-src")).toEqual(["'self'"]);
    expect(diretiva("frame-src")).toEqual(["https://challenges.cloudflare.com", "blob:"]);
    // Só o WebAssembly pode compilar em tempo de execução; blob: não vira origem de script.
    expect(diretiva("script-src")).not.toContain("blob:");
    expect(diretiva("object-src")).toEqual(["'none'"]);
  });

  it("unsafe-eval só existe em desenvolvimento, nunca em produção", () => {
    const producao = montarCsp("abc", {
      desenvolvimento: false,
      origemDoArmazenamento: "https://projeto.supabase.test",
    });
    expect(producao.split(/[\s;]+/)).not.toContain("'unsafe-eval'");
    expect(montarCsp("abc", { desenvolvimento: true }).split(/[\s;]+/)).toContain("'unsafe-eval'");
  });

  it("deixa o navegador enviar o lote ao Storage, e só a ele", () => {
    const comArmazenamento = montarCsp("abc", {
      desenvolvimento: false,
      origemDoArmazenamento: "https://projeto.supabase.test",
    });
    expect(comArmazenamento).toContain("connect-src 'self' https://projeto.supabase.test;");
    expect(montarCsp("abc", { desenvolvimento: false })).toContain("connect-src 'self';");
  });

  it("só entrar, criar conta, convite e as rotas de api e auth abrem sem sessão", () => {
    for (const p of [
      "/entrar",
      "/criar-conta",
      "/confira-seu-email",
      "/convite",
      "/termos",
      "/privacidade",
      "/dpa",
      "/api/v1/eu",
      "/auth/callback",
    ]) {
      expect(caminhoPublico(p)).toBe(true);
    }
    for (const p of [
      "/",
      "/clientes",
      "/configuracoes/equipe",
      "/entrarx",
      "/termosx",
      "/dpa-interno",
    ]) {
      expect(caminhoPublico(p)).toBe(false);
    }
  });
});
