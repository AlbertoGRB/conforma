import { test as base, type Browser, type BrowserContext } from "@playwright/test";
import { ESTADO_DO_SEED, ipUnico, type PessoaDoSeed } from "./dados.ts";

const TURNSTILE_DE_MENTIRA = `
window.turnstile = {
  render(_elemento, opcoes) { setTimeout(() => opcoes.callback("XXXX.DUMMY.TOKEN.XXXX"), 30); return "e2e"; },
  remove() {},
};`;

/**
 * Um navegador novo por pessoa. Cada contexto fala com o servidor por um IP inventado
 * (`x-real-ip`), para os limites por IP não somarem entre testes, e troca só o script do
 * widget do Turnstile: a conferência do token continua sendo feita pelo servidor.
 */
export async function novoContexto(browser: Browser, seed?: PessoaDoSeed): Promise<BrowserContext> {
  const contexto = await browser.newContext({
    ...(seed ? { storageState: ESTADO_DO_SEED[seed] } : {}),
    baseURL: "http://localhost:3000",
    locale: "pt-BR",
    extraHTTPHeaders: { "x-real-ip": ipUnico() },
  });
  await contexto.route("**/turnstile/v0/api.js*", (rota) =>
    rota.fulfill({ contentType: "application/javascript", body: TURNSTILE_DE_MENTIRA }),
  );
  return contexto;
}

export const test = base.extend<{ seed: PessoaDoSeed | undefined }>({
  /** Pessoa do seed já com sessão aberta; sem isso o contexto nasce deslogado. */
  seed: [undefined, { option: true }],
  context: async ({ browser, seed }, use) => {
    const contexto = await novoContexto(browser, seed);
    await use(contexto);
    await contexto.close();
  },
});

export { expect } from "@playwright/test";
