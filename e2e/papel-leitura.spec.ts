import { dados, pedirEscrita } from "./apoio/api.ts";
import { gerarCnpj, mascarar } from "./apoio/dados.ts";
import { expect, test } from "./apoio/teste.ts";

test.use({ seed: "leitura" });

test("o papel leitura não cadastra cliente: sem botão na tela e 403 na API", async ({
  page,
  context,
}) => {
  // Na tela: vê a carteira, mas não há como cadastrar.
  await page.goto("/clientes");
  await expect(page.getByRole("heading", { name: "Clientes", level: 1 })).toBeVisible();
  await expect(page.getByRole("table", { name: "Clientes do escritório" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Adicionar cliente" })).toHaveCount(0);

  await page.goto("/clientes/novo");
  await expect(page.getByText("O seu acesso é só de leitura.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cadastrar cliente" })).toHaveCount(0);

  // Na API: cadastrar responde 403 no envelope e não cria nada.
  const cnpj = gerarCnpj();
  const resposta = await pedirEscrita(context.request, "POST", "/api/v1/clientes", {
    cnpj: mascarar(cnpj),
    razaoSocial: "Empresa Teste Leitura Ltda",
    origem: "manual",
  });
  expect(resposta.status()).toBe(403);
  expect(((await resposta.json()) as { erro: { codigo: string } }).erro.codigo).toBe(
    "SEM_PERMISSAO",
  );

  const lista = await context.request.get("/api/v1/clientes", { params: { q: cnpj } });
  expect(await dados<unknown[]>(lista)).toHaveLength(0);

  // E contato novo em cliente existente também é recusado.
  const todos = await dados<{ id: string }[]>(await context.request.get("/api/v1/clientes"));
  const contato = await pedirEscrita(
    context.request,
    "POST",
    `/api/v1/clientes/${todos[0]!.id}/contatos`,
    { nome: "Contato Teste" },
  );
  expect(contato.status()).toBe(403);
});
