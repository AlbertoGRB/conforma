import { prepararDono } from "./apoio/api.ts";
import { SENHA_FORTE, emailUnico, gerarCnpj } from "./apoio/dados.ts";
import { esperarEmail, linkDoEmail } from "./apoio/mailpit.ts";
import { expect, novoContexto, test } from "./apoio/teste.ts";

test("o dono convida um analista, que cria o acesso pelo link do e-mail, vê os clientes e não gerencia a equipe", async ({
  browser,
  page,
  context,
}) => {
  const emailDoDono = emailUnico("dono-convite");
  const emailDoAnalista = emailUnico("analista-convidado");
  await prepararDono(context.request, {
    email: emailDoDono,
    cnpj: gerarCnpj(),
    nome: "Escritório Convite E2E",
  });

  // O dono convida pela tela de equipe e o e-mail chega ao Mailpit.
  await page.goto("/configuracoes/equipe");
  await page.getByRole("button", { name: "Convidar pessoa" }).click();
  await page.getByLabel("E-mail da pessoa").fill(emailDoAnalista);
  await page.getByLabel("Acesso", { exact: true }).selectOption({ label: "Analista" });
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page.getByRole("cell", { name: emailDoAnalista, exact: true })).toBeVisible();

  const mensagem = await esperarEmail(emailDoAnalista, "Convite para entrar em");
  expect(mensagem.assunto).toContain("Escritório Convite E2E");
  const link = linkDoEmail(mensagem, "/convite?token=");

  // Outro navegador, de quem ainda não tem conta: o link do e-mail abre o cadastro, com o e-mail
  // do convite já preenchido, e a pessoa entra direto no escritório, sem confirmar e-mail de novo.
  const contextoDoAnalista = await novoContexto(browser);
  try {
    const analista = await contextoDoAnalista.newPage();
    await analista.goto(link);
    await expect(analista.getByText("Escritório Convite E2E")).toBeVisible();
    await expect(analista.getByLabel("E-mail")).toHaveValue(emailDoAnalista);
    await analista.getByLabel("Seu nome").fill("Analista E2E");
    await analista.getByLabel("Senha", { exact: true }).fill(SENHA_FORTE);
    await analista.getByRole("button", { name: "Criar acesso e entrar" }).click();

    // Vê os clientes e não vê nada de gerenciar a equipe.
    await expect(analista).toHaveURL(/\/painel$/);
    await expect(analista.getByRole("heading", { name: "Painel", level: 1 })).toBeVisible();
    await analista.goto("/clientes");
    await expect(analista.getByRole("heading", { name: "Clientes", level: 1 })).toBeVisible();
    await expect(analista.getByRole("link", { name: "Adicionar cliente" })).toBeVisible();
    await analista.goto("/configuracoes/equipe");
    await expect(analista.getByText(emailDoDono)).toBeVisible();
    await expect(analista.getByRole("button", { name: "Convidar pessoa" })).toHaveCount(0);

    // Pela API o analista também não convida.
    const tentativa = await analista.request.post("/api/v1/convites", {
      headers: { origin: "http://localhost:3000" },
      data: { email: emailUnico("outra-pessoa"), papel: "leitura" },
    });
    expect(tentativa.status()).toBe(403);

    // O link do convite vale uma vez só.
    await analista.goto(link);
    await expect(analista.getByText(/Este convite não vale mais/)).toBeVisible();
    await expect(analista.getByLabel("Seu nome")).toHaveCount(0);
  } finally {
    await contextoDoAnalista.close();
  }

  // Na tela do dono, o analista já está na equipe.
  await page.reload();
  await expect(page.getByText(emailDoAnalista).first()).toBeVisible();
});
