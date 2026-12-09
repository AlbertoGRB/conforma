import { prepararDono } from "./apoio/api.ts";
import { comDigitoErrado, emailUnico, gerarCnpj, mascarar } from "./apoio/dados.ts";
import { expect, test } from "./apoio/teste.ts";

test("cadastrar cliente pelo CNPJ, recusar repetido e dígito errado, e adicionar contato", async ({
  page,
  context,
}) => {
  await prepararDono(context.request, {
    email: emailUnico("dono-clientes"),
    cnpj: gerarCnpj(),
    nome: "Escritório Clientes E2E",
  });
  const cnpj = gerarCnpj();

  // Cadastro pelo CNPJ: a consulta (servidor falso) preenche o resto.
  await page.goto("/clientes/novo");
  await page.getByLabel("CNPJ", { exact: true }).fill(mascarar(cnpj));
  await expect(page.getByLabel("Razão social")).toHaveValue(`EMPRESA TESTE ${cnpj} LTDA`);
  await expect(page.getByLabel("UF")).toHaveValue("SP");
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page).toHaveURL(/\/clientes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: `EMPRESA TESTE ${cnpj} LTDA` })).toBeVisible();

  // A consulta passou pelo servidor falso, nunca pela API de verdade.
  const chamadas = await page.request.get("http://127.0.0.1:4010/chamadas");
  expect(await chamadas.json()).toContain(`brasilapi/${cnpj}`);

  // Contato: nome, cargo e e-mail.
  await page.getByRole("tab", { name: "Contatos" }).click();
  await page.getByRole("button", { name: "Adicionar contato" }).first().click();
  await page.getByLabel("Nome do contato").fill("Contato Teste Silva");
  await page.getByLabel("Cargo").fill("Financeiro");
  await page.getByLabel("E-mail do contato").fill(emailUnico("contato"));
  await page.getByRole("button", { name: "Adicionar contato" }).last().click();
  await expect(page.getByRole("cell", { name: /^Contato Teste Silva/ })).toBeVisible();

  // CNPJ repetido no mesmo escritório mostra a mensagem do 409.
  await page.goto("/clientes/novo");
  await page.getByLabel("CNPJ", { exact: true }).fill(mascarar(cnpj));
  await expect(page.getByLabel("Razão social")).toHaveValue(`EMPRESA TESTE ${cnpj} LTDA`);
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByText("Este CNPJ já está na carteira.")).toBeVisible();
  await expect(page).toHaveURL(/\/clientes\/novo$/);

  // Dígito errado: recusado no campo, sem consulta e sem cadastro.
  const errado = comDigitoErrado(gerarCnpj());
  const consultas: string[] = [];
  page.on("request", (pedido) => {
    if (pedido.url().includes("/api/v1/cnpj/")) consultas.push(pedido.url());
  });
  await page.goto("/clientes/novo");
  await page.getByLabel("CNPJ", { exact: true }).fill(mascarar(errado));
  await expect(page.getByText("Confira o CNPJ: o dígito verificador não bate.")).toBeVisible();
  await page.getByLabel("Razão social").fill("Empresa Digito Errado Ltda");
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByText("Confira o CNPJ: o dígito verificador não bate.")).toBeVisible();
  await expect(page).toHaveURL(/\/clientes\/novo$/);
  expect(consultas).toEqual([]);
});
