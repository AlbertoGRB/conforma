import {
  criarContaConfirmada,
  dados,
  entrarPelaApi,
  pedirEscrita,
  prepararDono,
} from "./apoio/api.ts";
import { SENHA_FORTE, emailUnico, gerarCnpj } from "./apoio/dados.ts";
import { esperarEmail, linkDoEmail } from "./apoio/mailpit.ts";
import { expect, novoContexto, test } from "./apoio/teste.ts";

test("WhatsApp: só conecta depois de confirmar o número dedicado, mostra o erro amigável sem a Evolution e o histórico vem vazio", async ({
  page,
  context,
}) => {
  const api = context.request;
  await prepararDono(api, {
    email: emailUnico("dono-whatsapp"),
    cnpj: gerarCnpj(),
    nome: "Escritório WhatsApp E2E",
  });

  await page.goto("/configuracoes/conexoes/whatsapp");
  await expect(
    page.getByRole("heading", { name: "WhatsApp de avisos do escritório" }),
  ).toBeVisible();
  await expect(page.getByText("Não conectado", { exact: true })).toBeVisible();

  // Sem a confirmação marcada o botão fica parado.
  const conectar = page.getByRole("button", { name: "Conectar o número" });
  await expect(conectar).toBeDisabled();
  await expect(page.getByText("Marque a confirmação acima para mostrar o código.")).toBeVisible();

  // Pela API também: sem confirmar, a rota recusa antes de chamar a Evolution.
  const semConfirmar = await pedirEscrita(api, "POST", "/api/v1/whatsapp/conectar", {});
  expect(semConfirmar.status()).toBe(400);

  // Confirmado, o botão libera. A Evolution está fora do ar neste teste: erro amigável, sem código interno.
  await page.getByLabel("Confirmo que é um número separado, só para avisos").check();
  await expect(conectar).toBeEnabled();
  await conectar.click();
  await expect(
    page.getByText("O WhatsApp está indisponível agora. Tente de novo em instantes."),
  ).toBeVisible();
  await expect(page.getByText("Não conectado", { exact: true })).toBeVisible();
  const config = await dados<{ situacao: string }>(await api.get("/api/v1/whatsapp"));
  expect(config.situacao).toBe("desconectado");

  // O histórico de envios começa vazio.
  await page.goto("/configuracoes/conexoes/historico");
  await expect(page.getByRole("heading", { name: "Histórico de envios" })).toBeVisible();
  await expect(page.getByText("Nenhum envio ainda")).toBeVisible();
});

test("IA: o dono liga, desliga e troca o tom, e o estado continua depois de recarregar; o analista vê os controles desabilitados", async ({
  page,
  context,
  browser,
}) => {
  const emailDoAnalista = emailUnico("analista-ia");
  await prepararDono(context.request, {
    email: emailUnico("dono-ia"),
    cnpj: gerarCnpj(),
    nome: "Escritório IA E2E",
  });

  await page.goto("/configuracoes/conexoes/ia");
  const ligada = page.getByLabel("Usar a IA para redigir os textos");
  const tom = page.getByLabel("Tom dos textos");
  await expect(ligada).toBeEnabled();
  await expect(tom).toBeEnabled();

  // Desliga: aparece o aviso do texto padrão e o estado fica depois de recarregar.
  // O campo só muda depois que o servidor responde: clica e espera o estado novo.
  await ligada.click();
  await expect(ligada).not.toBeChecked();
  await expect(
    page.getByText("Com a IA desligada, todo texto sai no texto padrão do Conforma."),
  ).toBeVisible();
  await page.reload();
  await expect(ligada).not.toBeChecked();

  // Liga de novo e continua ligada.
  await ligada.click();
  await expect(ligada).toBeChecked();
  await expect(
    page.getByText("Com a IA desligada, todo texto sai no texto padrão do Conforma."),
  ).toHaveCount(0);
  await page.reload();
  await expect(ligada).toBeChecked();

  // Troca o tom e ele continua depois de recarregar. O select muda na hora, antes de o servidor
  // responder: espera a gravação, senão o reload abandona o pedido no meio.
  const gravou = () =>
    page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/v1/ia" && r.request().method() === "PATCH",
    );
  const proximo = gravou();
  await tom.selectOption({ label: "Próximo" });
  expect((await proximo).status()).toBe(200);
  await page.reload();
  await expect(tom).toHaveValue("proximo");
  const formal = gravou();
  await tom.selectOption({ label: "Formal" });
  expect((await formal).status()).toBe(200);
  await page.reload();
  await expect(tom).toHaveValue("formal");

  // Sem chave da OpenAI, o uso do mês segue zerado.
  await expect(page.getByText(/^0 de 2\.000 textos/)).toBeVisible();

  // O dono convida um analista, que aceita em outro navegador.
  const convite = await pedirEscrita(context.request, "POST", "/api/v1/convites", {
    email: emailDoAnalista,
    papel: "analista",
  });
  expect(convite.status()).toBe(201);
  const email = await esperarEmail(emailDoAnalista, "Convite para entrar em");
  const token = new URL(linkDoEmail(email, "/convite?token=")).searchParams.get("token")!;

  const contextoDoAnalista = await novoContexto(browser);
  try {
    const api = contextoDoAnalista.request;
    await criarContaConfirmada(api, {
      nome: "Analista E2E",
      email: emailDoAnalista,
      senha: SENHA_FORTE,
    });
    await entrarPelaApi(api, emailDoAnalista, SENHA_FORTE);
    const aceite = await pedirEscrita(api, "POST", "/api/v1/convites/aceitar", { token });
    expect(aceite.status()).toBe(200);

    // Ele vê a IA como o dono deixou, mas sem poder mexer.
    const tela = await contextoDoAnalista.newPage();
    await tela.goto("/configuracoes/conexoes/ia");
    await expect(tela.getByLabel("Usar a IA para redigir os textos")).toBeDisabled();
    await expect(tela.getByLabel("Tom dos textos")).toBeDisabled();
    await expect(tela.getByLabel("Tom dos textos")).toHaveValue("formal");
    await expect(tela.getByText("Só quem é dono do escritório muda estas opções.")).toBeVisible();

    // Pela API o analista também não muda nada.
    const tentativa = await pedirEscrita(api, "PATCH", "/api/v1/ia", { ligada: false });
    expect(tentativa.status()).toBe(403);
  } finally {
    await contextoDoAnalista.close();
  }
});
