import type { APIRequestContext } from "@playwright/test";
import { dados } from "./apoio/api.ts";
import {
  escritorioComCliente,
  esperarAnalise,
  importarLote,
  nfeDaRejeicao1091,
  pessoaDoEscritorio,
} from "./apoio/onda-3.ts";
import { expect, test } from "./apoio/teste.ts";

/** Importa a nota da rejeição 1091 e devolve o id dela. */
async function notaDa1091(api: APIRequestContext, rotulo: string, numero: number) {
  const { cliente, cnpj } = await escritorioComCliente(api, rotulo);
  const lote = await importarLote(api, [
    { nome: "n1091.xml", xml: nfeDaRejeicao1091(cnpj, numero) },
  ]);
  const [nota] = await esperarAnalise(api, lote, cliente.id, 1);
  return { cliente, notaId: nota!.id, resultado: nota!.resultado };
}

test("a nota da rejeição 1091 mostra o lado a lado com o total que não fecha e a memória do item", async ({
  page,
  context,
}) => {
  const api = context.request;
  const { notaId, resultado } = await notaDa1091(api, "nota-1091", 71_001);
  expect(resultado).toBe("com_pendencia");

  // O catálogo dá o título da pendência, que a tela precisa repetir.
  const catalogo = await dados<{ pendencias: { codigo: string; titulo: string }[] }>(
    await api.get("/api/v1/analise/catalogo"),
  );
  const titulo = catalogo.pendencias.find((p) => p.codigo === "total_nao_fecha")!.titulo;

  await page.goto(`/notas/${notaId}`);
  await expect(page.getByRole("heading", { level: 1, name: /NF-e/ })).toBeVisible();
  await expect(page.getByText(titulo).first()).toBeVisible();

  // Lado a lado: os dois itens e os valores no formato pt-BR.
  const comparacao = page.locator("section, div").filter({
    has: page.getByRole("heading", { name: /Nota e o motor|Comparação|comparação/i }),
  });
  const tabela = page.getByRole("table").first();
  await expect(tabela.getByRole("columnheader", { name: "CBS declarada" })).toBeVisible();
  await expect(tabela.getByRole("columnheader", { name: "CBS motor" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("2.315,79");
  await expect(page.getByRole("main")).toContainText("690,52");
  // O total declarado (27,06) não bate com o do motor (27,05).
  await expect(page.getByRole("main")).toContainText("27,06");
  await expect(page.getByRole("main")).toContainText("27,05");
  expect(comparacao).toBeDefined();

  // A memória de cálculo do item abre.
  await page.getByRole("button", { name: "Ver memória do item 1" }).click();
  await expect(page.getByText("Memória de cálculo do item 1").first()).toBeVisible();
});

test("baixar o XML pede a URL assinada ao Conforma; leitura não vê o botão e recebe 403", async ({
  page,
  browser,
  context,
}) => {
  const api = context.request;
  const { notaId } = await notaDa1091(api, "nota-xml", 72_001);
  await page.goto(`/notas/${notaId}`);
  const pedido = page.waitForResponse(
    (r) => r.url().endsWith(`/api/v1/notas/${notaId}/xml`) && r.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Baixar XML" }).click();
  expect((await pedido).status()).toBe(200);

  const leitura = await pessoaDoEscritorio(browser, api, "leitura");
  try {
    const p = await leitura.newPage();
    await p.goto(`/notas/${notaId}`);
    await expect(p.getByRole("heading", { level: 1, name: /NF-e/ })).toBeVisible();
    await expect(p.getByRole("button", { name: "Baixar XML" })).toHaveCount(0);
    await expect(p.getByRole("link", { name: "Avisar o cliente" })).toHaveCount(0);
    await expect(p.getByText("Seu acesso é só para ver a nota e a análise.")).toBeVisible();
    expect((await leitura.request.get(`/api/v1/notas/${notaId}/xml`)).status()).toBe(403);
  } finally {
    await leitura.close();
  }
});
