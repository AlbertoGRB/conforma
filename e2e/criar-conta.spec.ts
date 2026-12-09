import { SENHA_FORTE, emailUnico, gerarCnpj, mascarar } from "./apoio/dados.ts";
import { esperarEmail, linkDoEmail } from "./apoio/mailpit.ts";
import { expect, test } from "./apoio/teste.ts";

test("criar conta, confirmar pelo e-mail, criar o escritório pelo CNPJ e chegar à área logada", async ({
  page,
}) => {
  const email = emailUnico("nova-pessoa");
  const cnpj = gerarCnpj();

  await page.goto("/criar-conta");
  await page.getByLabel("Seu nome").fill("Marina E2E");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA_FORTE);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/confira-seu-email/);

  // O e-mail de confirmação chega ao Mailpit e o link confirma a conta.
  const mensagem = await esperarEmail(email, "Confirme seu e-mail no Conforma");
  await page.goto(linkDoEmail(mensagem, "/auth/v1/verify"));

  // O link volta para o web: com a sessão aberta cai em Boas-vindas, senão a pessoa entra.
  await page.waitForURL(/\/(boas-vindas|entrar)/);
  if (new URL(page.url()).pathname === "/entrar") {
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(SENHA_FORTE);
    await page.getByRole("button", { name: "Entrar" }).click();
  }
  await expect(page).toHaveURL(/\/boas-vindas/);
  await expect(page.getByRole("heading", { name: /Olá, Marina/ })).toBeVisible();

  // O CNPJ digitado preenche o nome do escritório (consulta ao servidor falso de CNPJ).
  await page.getByLabel("CNPJ do escritório").fill(mascarar(cnpj));
  await expect(page.getByLabel("Razão social")).toHaveValue(`EMPRESA TESTE ${cnpj} LTDA`);

  // Sem os três aceites o escritório não é criado.
  await page.getByRole("button", { name: "Criar escritório" }).click();
  await expect(page.getByText("Aceite para continuar.")).toHaveCount(3);

  await page.getByLabel(/Termos de uso/).check();
  await page.getByLabel(/Política de privacidade/).check();
  await page.getByLabel(/contrato de tratamento de dados/).check();
  await page.getByRole("button", { name: "Criar escritório" }).click();

  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByRole("heading", { name: "Painel", level: 1 })).toBeVisible();

  // Os três aceites ficaram gravados: não sobra documento pendente.
  const eu = await page.request.get("/api/v1/eu");
  const { dados } = (await eu.json()) as {
    dados: { papel: string; aceitesPendentes: string[]; escritorio: { cnpj: string } };
  };
  expect(dados.papel).toBe("dono");
  expect(dados.aceitesPendentes).toEqual([]);
  expect(dados.escritorio.cnpj).toBe(cnpj);
});
