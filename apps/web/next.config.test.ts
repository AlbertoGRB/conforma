import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import nextConfig from "./next.config";

// O mesmo casador de caminhos que o Next usa no `source` dos cabeçalhos (vem sem tipos).
const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  pathToRegexp: (caminho: string) => RegExp;
};

const SHA = "35426a6dd11d6f4dfdc01ccc348d993d8d80be2ac405dd4900d71d6dc9f7328d";

describe("cabeçalhos HTTP", () => {
  it("/enviar/:path* sai com Referrer-Policy no-referrer e Cache-Control no-store, depois da regra geral", async () => {
    const regras = await nextConfig.headers!();
    const geral = regras.findIndex((r) => r.source === "/:path*");
    const envio = regras.findIndex((r) => r.source === "/enviar/:path*");
    expect(envio).toBeGreaterThan(geral);
    expect(regras[envio]!.headers).toEqual(
      expect.arrayContaining([
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "no-store" },
      ]),
    );
  });

  it("o resto do site continua com a política de referrer padrão", async () => {
    const regras = await nextConfig.headers!();
    const geral = regras.find((r) => r.source === "/:path*")!;
    expect(geral.headers).toContainEqual({
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    });
  });

  it("o gerador de DANFSe com o SHA-256 no nome fica em cache por um ano; o manifesto, não", async () => {
    const regras = await nextConfig.headers!();
    const imutaveis = regras.filter((r) =>
      r.headers.some(
        (h) => h.key === "Cache-Control" && h.value === "public, max-age=31536000, immutable",
      ),
    );
    expect(imutaveis).toHaveLength(1);
    const casa = (caminho: string) => pathToRegexp(imutaveis[0]!.source).test(caminho);

    expect(casa(`/danfse/danfse.${SHA}.wasm`)).toBe(true);
    expect(casa("/danfse/wasm_exec.0c949f49.js")).toBe(true);
    expect(casa("/danfse/manifesto.json")).toBe(false);
    expect(casa("/danfse/danfse.wasm")).toBe(false);
    expect(casa("/danfse/wasm_exec.js")).toBe(false);
  });
});
