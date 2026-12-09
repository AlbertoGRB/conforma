import { existsSync } from "node:fs";
import {
  escritorioComCliente,
  esperarAnalise,
  importarLote,
  nfeDeProducao,
  nfseDeProducao,
  pessoaDoEscritorio,
} from "./apoio/onda-3.ts";
import { expect, test } from "./apoio/teste.ts";

const MANIFESTO = "apps/web/public/danfse/manifesto.json";
/** Origens que o navegador pode falar durante o DANFSe: o web e o Storage do Supabase local. */
const ORIGENS_PERMITIDAS = ["http://localhost:3000", "http://127.0.0.1:54321"];

test("DANFSe da NFS-e é gerado no navegador e o XML só é pedido ao Conforma e ao Storage", async ({
  page,
  context,
}) => {
  test.skip(
    !existsSync(MANIFESTO),
    "O WASM do gerador não está montado: rode `pnpm --filter @conforma/web danfse:build` (precisa do Go 1.27.0).",
  );
  const api = context.request;
  const { cliente, cnpj } = await escritorioComCliente(api, "danfse");
  const lote = await importarLote(api, [{ nome: "nfse.xml", xml: nfseDeProducao(cnpj) }]);
  const [nota] = await esperarAnalise(api, lote, cliente.id, 1);

  await page.goto(`/notas/${nota!.id}`);
  await expect(page.getByRole("heading", { name: "DANFSe", level: 2 })).toBeVisible();

  const chamadas: string[] = [];
  page.on("request", (r) => chamadas.push(r.url()));
  await page.getByRole("button", { name: "Abrir o DANFSe" }).click();
  await expect(page.getByText("DANFSe pronto.")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("link", { name: "Baixar PDF" })).toBeVisible();
  await expect(page.locator('iframe[title="DANFSe da nota"]')).toBeVisible();

  // O XML veio pelo Conforma e pelo Storage local; nenhuma chamada saiu para terceiro.
  const externas = chamadas.filter(
    (u) => /^https?:/.test(u) && !ORIGENS_PERMITIDAS.some((origem) => u.startsWith(origem + "/")),
  );
  expect(externas).toEqual([]);
  expect(chamadas.some((u) => u.endsWith(`/api/v1/notas/${nota!.id}/xml`))).toBe(true);
});

test("NF-e não tem a aba do DANFSe e leitura não gera o PDF", async ({
  page,
  browser,
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await escritorioComCliente(api, "danfse-nfe");
  const lote = await importarLote(api, [
    { nome: "nfe.xml", xml: nfeDeProducao(cnpj, 75_001, "nota-18300-correta.xml") },
  ]);
  const [nota] = await esperarAnalise(api, lote, cliente.id, 1);
  await page.goto(`/notas/${nota!.id}`);
  await expect(page.getByText("O Conforma gera o DANFSe da NFS-e")).toBeVisible();
  await expect(page.getByRole("button", { name: "Abrir o DANFSe" })).toHaveCount(0);

  const lote2 = await importarLote(api, [{ nome: "nfse.xml", xml: nfseDeProducao(cnpj, 75_501) }]);
  const notas = await esperarAnalise(api, lote2, cliente.id, 2);
  const nfse = notas.find((n) => n.id !== nota!.id)!;
  const leitura = await pessoaDoEscritorio(browser, api, "leitura");
  try {
    const p = await leitura.newPage();
    await p.goto(`/notas/${nfse.id}`);
    await expect(
      p.getByText("Seu acesso não inclui baixar o XML, então o DANFSe não está disponível."),
    ).toBeVisible();
    await expect(p.getByRole("button", { name: "Abrir o DANFSe" })).toHaveCount(0);
  } finally {
    await leitura.close();
  }
});
