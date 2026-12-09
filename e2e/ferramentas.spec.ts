import { existsSync } from "node:fs";
import { nfseDeProducao } from "./apoio/onda-3.ts";
import { expect, test } from "./apoio/teste.ts";

const MANIFESTO = "apps/web/public/danfse/manifesto.json";
const ORIGEM = "http://localhost:3000";

test("a página de ferramentas abre sem login e mostra o convite ao teste grátis", async ({
  page,
}) => {
  await page.goto("/ferramentas");
  await expect(page).toHaveURL(/\/ferramentas$/);
  await expect(page.getByRole("heading", { name: "Ferramentas grátis", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Começar o teste grátis" })).toBeVisible();
});

test("DANFSe sem login: o XML escolhido nunca sai do navegador", async ({ page }) => {
  test.skip(
    !existsSync(MANIFESTO),
    "O WASM do gerador não está montado: rode `pnpm --filter @conforma/web danfse:build` (precisa do Go 1.27.0).",
  );
  await page.goto("/ferramentas");

  const posts: string[] = [];
  const externas: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && r.method() !== "HEAD") posts.push(`${r.method()} ${r.url()}`);
    if (/^https?:/.test(r.url()) && !r.url().startsWith(ORIGEM + "/")) externas.push(r.url());
  });

  await page.getByLabel("Escolha o XML da NFS-e").setInputFiles({
    name: "nfse.xml",
    mimeType: "application/xml",
    buffer: Buffer.from(nfseDeProducao("11222333000181"), "utf8"),
  });
  await expect(page.getByText("DANFSe pronto.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("link", { name: "Baixar PDF" })).toBeVisible();

  expect(posts).toEqual([]);
  expect(externas).toEqual([]);
});

test("a consulta recusa busca curta e responde a uma busca sem sessão", async ({ page }) => {
  await page.goto("/ferramentas");
  const campo = page.getByLabel("Código ou palavra");

  await campo.fill("a");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Digite pelo menos 2" })).toBeVisible();

  const resposta = page.waitForResponse(
    (r) => r.url().includes("/api/v1/publico/classificacoes") && r.request().method() === "GET",
  );
  await campo.fill("transporte");
  await page.getByRole("button", { name: "Buscar" }).click();
  expect((await resposta).status()).toBe(200);
});

test("a API pública de classificações vale sem cookie e recusa parâmetro desconhecido", async ({
  playwright,
  baseURL,
}) => {
  const anonimo = await playwright.request.newContext({ baseURL });
  try {
    expect((await anonimo.get("/api/v1/publico/classificacoes?busca=transporte")).status()).toBe(
      200,
    );
    expect((await anonimo.get("/api/v1/publico/classificacoes?busca=a")).status()).toBe(400);
    expect((await anonimo.get("/api/v1/publico/classificacoes?busca=abc&x=1")).status()).toBe(400);
  } finally {
    await anonimo.dispose();
  }
});
