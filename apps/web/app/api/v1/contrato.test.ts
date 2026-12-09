import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import type { ManipuladorDeRota } from "@/server/definir-rota";
import { criarFalsas, ORIGEM, type Falsas } from "@/server/testes/falsas";

type Modulo = Record<string, unknown>;
const modulos = {
  ...import.meta.glob<Modulo>("./**/route.ts", { eager: true }),
  ...import.meta.glob<Modulo>("../../auth/**/route.ts", { eager: true }),
};

const UUID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const METODOS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

const caminhoReal = (arquivo: string) =>
  arquivo
    .replace(/^\.\.\/\.\.\/auth/, "/auth")
    .replace(/^\./, "/api/v1")
    .replace(/\/route\.ts$/, "")
    .replace("[cnpj]", "11222333000181")
    .replace(/\[[^\]]+\]/g, UUID);

const rotas = Object.entries(modulos).flatMap(([arquivo, modulo]) =>
  Object.entries(modulo)
    .filter(([metodo]) => METODOS.includes(metodo))
    .map(([metodo, manipulador]) => ({
      arquivo,
      metodo,
      caminho: caminhoReal(arquivo),
      publica:
        arquivo.includes("/publico/") ||
        arquivo.includes("/webhooks/") ||
        arquivo.includes("auth/callback"),
      // Webhook vem de servidor de outro provedor: sem Origin, conferido por assinatura ou token.
      webhook: arquivo.includes("/webhooks/"),
      manipulador: manipulador as ManipuladorDeRota,
    })),
);

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const chamar = (r: (typeof rotas)[number], cabecalhos: Record<string, string> = {}) =>
  r.manipulador(
    new Request(`${ORIGEM}${r.caminho}`, {
      method: r.metodo,
      headers: { ...(r.metodo === "GET" ? {} : { origin: ORIGEM }), ...cabecalhos },
    }),
    { params: Promise.resolve({}) },
  );

describe("toda rota da api/v1", () => {
  it("foi encontrada (a 001 tem 22 arquivos de rota; cada spec seguinte só soma)", () => {
    expect(Object.keys(modulos).length).toBeGreaterThanOrEqual(22);
    expect(rotas.length).toBeGreaterThanOrEqual(28);
  });

  it.each(rotas.filter((r) => !r.publica))(
    "$metodo $caminho responde 401 sem sessão, no envelope",
    async (r) => {
      const resposta = await chamar(r);
      expect(resposta.status).toBe(401);
      const corpo = await resposta.json();
      expect(corpo.erro.codigo).toBe("SEM_SESSAO");
      expect(typeof corpo.erro.idRequisicao).toBe("string");
    },
  );

  it.each(rotas.filter((r) => r.metodo !== "GET" && !r.webhook))(
    "$metodo $caminho responde 403 para Origin de outro site",
    async (r) => {
      falsas.entrarComo("dono");
      const resposta = await chamar(r, { origin: "https://site-malvado.test" });
      expect(resposta.status).toBe(403);
      expect((await resposta.json()).erro.codigo).toBe("SEM_PERMISSAO");
    },
  );
});
