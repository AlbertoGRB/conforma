import { dados, pedirEscrita, prepararDono } from "./apoio/api.ts";
import { emailUnico, gerarCnpj } from "./apoio/dados.ts";
import { expect, novoContexto, test } from "./apoio/teste.ts";

type Cliente = { id: string; cnpj: string; razaoSocial: string };

test.use({ seed: "dono" });

test("um escritório não vê nem toca nos clientes de outro", async ({ browser, context, page }) => {
  // Escritório A: o Contábil Aurora do seed, com a carteira cheia.
  const doA = await dados<Cliente[]>(await context.request.get("/api/v1/clientes"));
  expect(doA.length).toBeGreaterThan(0);
  const clienteDoA = doA[0]!;

  await page.goto("/clientes");
  await expect(page.getByText(clienteDoA.razaoSocial)).toBeVisible();

  // Escritório B: criado agora, em outro navegador.
  const contextoDeB = await novoContexto(browser);
  try {
    await prepararDono(contextoDeB.request, {
      email: emailUnico("dono-b"),
      cnpj: gerarCnpj(),
      nome: "Escritório B E2E",
    });

    // Pela tela, B não vê nada do A.
    const telaDeB = await contextoDeB.newPage();
    await telaDeB.goto("/clientes");
    await expect(telaDeB.getByText("Nenhum cliente cadastrado ainda")).toBeVisible();
    await expect(telaDeB.getByText(clienteDoA.razaoSocial)).toHaveCount(0);

    // Pela API: ler, alterar e apagar um cliente do A com a sessão de B dá 404.
    const url = `/api/v1/clientes/${clienteDoA.id}`;
    const leitura = await contextoDeB.request.get(url);
    expect(leitura.status()).toBe(404);
    expect(((await leitura.json()) as { erro: { codigo: string } }).erro.codigo).toBe(
      "NAO_ENCONTRADO",
    );
    const alteracao = await pedirEscrita(contextoDeB.request, "PATCH", url, {
      situacao: "arquivado",
    });
    expect(alteracao.status()).toBe(404);
    const exclusao = await pedirEscrita(contextoDeB.request, "DELETE", url);
    expect(exclusao.status()).toBe(404);
    expect((await contextoDeB.request.get(`${url}/contatos`)).status()).toBe(404);

    // O mesmo CNPJ pode existir nos dois escritórios.
    const igual = await pedirEscrita(contextoDeB.request, "POST", "/api/v1/clientes", {
      cnpj: clienteDoA.cnpj,
      razaoSocial: "Mesma Empresa no B Ltda",
      origem: "manual",
    });
    expect(igual.status()).toBe(201);
  } finally {
    await contextoDeB.close();
  }

  // O cliente do A continua intacto.
  const depois = await dados<Cliente>(
    await context.request.get(`/api/v1/clientes/${clienteDoA.id}`),
  );
  expect(depois.razaoSocial).toBe(clienteDoA.razaoSocial);
});
