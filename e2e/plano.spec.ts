import { dados, pedirEscrita, prepararDono } from "./apoio/api.ts";
import { emailUnico, gerarCnpj, mascarar } from "./apoio/dados.ts";
import { suspenderConta } from "./apoio/supabase.ts";
import { expect, test } from "./apoio/teste.ts";

type Eu = { escritorio: { id: string } };

test("escritório novo vê a faixa do teste grátis e o painel do plano; assinar sem preço mostra 'preço em definição'", async ({
  page,
  context,
}) => {
  await prepararDono(context.request, {
    email: emailUnico("dono-plano"),
    cnpj: gerarCnpj(),
    nome: "Escritório Plano E2E",
  });

  // A faixa do teste aparece em qualquer tela logada.
  await page.goto("/clientes");
  await expect(page.getByText(/Faltam \d+ dias do teste grátis\./)).toBeVisible();
  await expect(page.getByRole("link", { name: "Escolher um plano" })).toBeVisible();

  // O painel do plano mostra a situação e o uso.
  await page.goto("/configuracoes/plano");
  await expect(page.getByRole("heading", { name: /^Plano Escritório/ })).toBeVisible();
  await expect(page.getByText("Em teste", { exact: true })).toBeVisible();
  await expect(page.getByText(/0 de 60 CNPJs em uso/).first()).toBeVisible();
  await expect(page.getByText("Limite do plano: 60 CNPJs", { exact: false })).toBeVisible();

  // Os três planos estão sem preço: nenhum botão de assinar, só o aviso.
  await expect(page.getByRole("heading", { name: "Planos" })).toBeVisible();
  await expect(
    page.getByText("Ainda não dá para assinar este plano: o preço está em definição."),
  ).toHaveCount(3);
  await expect(page.getByRole("button", { name: /^Assinar/ })).toHaveCount(0);

  // Pela API, assinar também é recusado com o detalhe PRECO_EM_DEFINICAO.
  const assinatura = await pedirEscrita(context.request, "POST", "/api/v1/plano/assinar", {
    plano: "escritorio",
  });
  expect(assinatura.status()).toBe(422);
  const corpo = (await assinatura.json()) as {
    erro: { codigo: string; detalhes: { codigo: string }[] };
  };
  expect(corpo.erro.codigo).toBe("REGRA_DE_NEGOCIO");
  expect(corpo.erro.detalhes.map((d) => d.codigo)).toContain("PRECO_EM_DEFINICAO");
});

test("conta suspensa pelo banco: criar cliente mostra a mensagem de conta suspensa e a faixa aparece", async ({
  page,
  context,
}) => {
  const api = context.request;
  await prepararDono(api, {
    email: emailUnico("dono-suspensa"),
    cnpj: gerarCnpj(),
    nome: "Escritório Suspensa E2E",
  });
  const eu = await dados<Eu>(await api.get("/api/v1/eu"));
  await suspenderConta(eu.escritorio.id);

  // Pela API: escrita recusada com CONTA_SUSPENSA; leitura continua.
  const cnpj = gerarCnpj();
  const pelaApi = await pedirEscrita(api, "POST", "/api/v1/clientes", {
    cnpj,
    razaoSocial: "Cliente Barrado Ltda",
    origem: "manual",
  });
  expect(pelaApi.status()).toBe(422);
  const erro = (await pelaApi.json()) as { erro: { detalhes: { codigo: string }[] } };
  expect(erro.erro.detalhes.map((d) => d.codigo)).toContain("CONTA_SUSPENSA");
  expect((await api.get("/api/v1/clientes")).status()).toBe(200);

  // Pela tela: a faixa de conta suspensa e a mensagem clara ao tentar cadastrar.
  await page.goto("/clientes/novo");
  await expect(page.getByText("Conta suspensa", { exact: true })).toBeVisible();
  await page.getByLabel("CNPJ", { exact: true }).fill(mascarar(cnpj));
  await expect(page.getByLabel("Razão social")).toHaveValue(`EMPRESA TESTE ${cnpj} LTDA`);
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByText(/A conta está só para leitura/)).toBeVisible();
  await expect(page).toHaveURL(/\/clientes\/novo$/);

  // O painel do plano segue aberto e mostra a situação.
  await page.goto("/configuracoes/plano");
  await expect(page.getByText("Suspensa", { exact: true })).toBeVisible();
});
