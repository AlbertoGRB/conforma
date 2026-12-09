import { expect, test } from "./apoio/teste.ts";

const PORTA_DO_SUPABASE = ":54321";
const URL_ASSINADA = "/storage/v1/object/sign/";

test.use({ seed: "dono" });

test("o navegador não guarda token, não fala com o Supabase e recebe CSP com nonce", async ({
  page,
  context,
}) => {
  const requisicoes: string[] = [];
  page.on("request", (pedido) => requisicoes.push(pedido.url()));
  const resposta = await page.goto("/clientes");
  await expect(page.getByRole("heading", { name: "Clientes", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Nenhum token de sessão em document.cookie, localStorage ou sessionStorage.
  const visivel = await page.evaluate(() => ({
    cookie: document.cookie,
    local: JSON.stringify({ ...localStorage }),
    sessao: JSON.stringify({ ...sessionStorage }),
  }));
  expect(visivel.cookie).toBe("");
  for (const texto of [visivel.local, visivel.sessao]) {
    expect(texto).not.toMatch(/sb-|access_token|refresh_token|eyJ[\w-]+\.[\w-]+\./);
  }

  // O cookie da sessão existe, mas só o servidor lê (HttpOnly) e não viaja para outro site.
  const cookiesDeSessao = (await context.cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(cookiesDeSessao.length).toBeGreaterThan(0);
  for (const cookie of cookiesDeSessao) {
    expect(cookie.httpOnly, cookie.name).toBe(true);
    expect(cookie.sameSite, cookie.name).toBe("Lax");
  }

  // Nenhuma requisição da página vai ao Supabase, a não ser URL assinada de imagem.
  const aoSupabase = requisicoes.filter(
    (url) => url.includes(PORTA_DO_SUPABASE) && !url.includes(URL_ASSINADA),
  );
  expect(aoSupabase).toEqual([]);

  // CSP com nonce, e os scripts da página carregam com esse nonce.
  const csp = resposta!.headers()["content-security-policy"] ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce, "nonce na CSP").toBeTruthy();
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("default-src 'self'");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  // O navegador esconde o atributo `nonce` do DOM; a propriedade continua legível.
  const scriptsComNonce = await page.evaluate(
    (esperado) => [...document.scripts].filter((s) => s.nonce === esperado).length,
    nonce,
  );
  expect(scriptsComNonce).toBeGreaterThan(0);
});
