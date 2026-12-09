import { randomInt } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { dados, pedirEscrita, prepararDono } from "./apoio/api.ts";
import { SEGREDO_DO_EMAIL_DE_ENTRADA } from "./apoio/ambiente.ts";
import { emailUnico, gerarCnpj } from "./apoio/dados.ts";
import {
  assinarParaTeste,
  cabecalhosAssinados,
  emailComXml,
  montarZip,
  nfeAssinadaDe,
  nfeDe,
  nfseDe,
  semAssinatura,
} from "./apoio/notas.ts";
import { esperarAnalise, nfeDeProducao } from "./apoio/onda-3.ts";
import { notasDoCliente } from "./apoio/supabase.ts";
import { expect, test } from "./apoio/teste.ts";

type Cliente = { id: string; cnpj: string; razaoSocial: string };
type Lote = { id: string; origem: string; situacao: string };

async function cadastrarCliente(api: APIRequestContext, cnpj: string, razaoSocial: string) {
  const resposta = await pedirEscrita(api, "POST", "/api/v1/clientes", {
    cnpj,
    razaoSocial,
    origem: "manual",
  });
  expect(resposta.status(), await resposta.text()).toBe(201);
  return dados<Cliente>(resposta);
}

/** O quadrinho do resumo do lote que tem o rótulo pedido (número em cima, rótulo embaixo). */
function quadroDoResumo(page: Page, rotulo: string) {
  return page.locator("dl > div").filter({ has: page.getByText(rotulo, { exact: true }) });
}

test("importar um ZIP misto e ver o resumo certo depois que o worker processa", async ({
  page,
  context,
}) => {
  await prepararDono(context.request, {
    email: emailUnico("dono-importar"),
    cnpj: gerarCnpj(),
    nome: "Escritório Importar E2E",
  });
  const cnpjA = gerarCnpj();
  const cnpjB = gerarCnpj();
  const cnpjNovo = gerarCnpj();
  await cadastrarCliente(context.request, cnpjA, "Cliente A Importar Ltda");
  await cadastrarCliente(context.request, cnpjB, "Cliente B Importar Ltda");

  // 2 clientes da carteira (2 NF-e e 2 NFS-e), 1 nota repetida, 1 PDF e 1 CNPJ fora da carteira.
  const repetida = nfeDe(cnpjA);
  const zip = montarZip([
    { nome: "a-1.xml", dados: Buffer.from(repetida) },
    { nome: "a-2.xml", dados: Buffer.from(nfeDe(cnpjA)) },
    { nome: "b-1.xml", dados: Buffer.from(nfseDe(cnpjB)) },
    { nome: "b-2.xml", dados: Buffer.from(nfseDe(cnpjB)) },
    { nome: "a-1-repetida.xml", dados: Buffer.from(repetida) },
    { nome: "boleto.pdf", dados: Buffer.from("%PDF-1.4 sintetico") },
    { nome: "novo.xml", dados: Buffer.from(nfeDe(cnpjNovo)) },
  ]);

  await page.goto("/importar");
  await page.getByLabel("Selecionar arquivos").setInputFiles({
    name: "notas-do-mes.zip",
    mimeType: "application/zip",
    buffer: zip,
  });

  await expect(page.getByRole("heading", { name: "Lote concluído" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(quadroDoResumo(page, "arquivos recebidos")).toContainText("7");
  await expect(quadroDoResumo(page, "notas lidas")).toContainText("5");
  await expect(quadroDoResumo(page, "repetidas, ignoradas")).toContainText("1");
  await expect(quadroDoResumo(page, "em quarentena")).toContainText("1");
  await expect(quadroDoResumo(page, "clientes novos")).toContainText("1");
  await expect(page.getByText("1 · Não é nota")).toBeVisible();
  await expect(
    page.getByText("O Conforma cadastrou 1 cliente novo pelo CNPJ das notas."),
  ).toBeVisible();

  // O cliente novo entrou na carteira pelo CNPJ da nota.
  const carteira = await dados<Cliente[]>(await context.request.get("/api/v1/clientes"));
  expect(carteira.map((c) => c.cnpj)).toContain(cnpjNovo);

  // O lote fica na lista de lotes recentes.
  await page.getByRole("button", { name: "Enviar outro lote" }).click();
  await expect(page.getByRole("button", { name: /Ver o lote de/ })).toBeVisible();
});

test("e-mail com nota assinada de um cliente da carteira aparece analisada, sem nenhuma ação do escritório", async ({
  context,
}) => {
  const api = context.request;
  await prepararDono(api, {
    email: emailUnico("dono-email-feliz"),
    cnpj: gerarCnpj(),
    nome: "Escritório E-mail Feliz E2E",
  });
  const cliente = await cadastrarCliente(api, gerarCnpj(), "Cliente E-mail Feliz Ltda");
  const { endereco } = await dados<{ endereco: string }>(await api.get("/api/v1/entrada"));
  const para = endereco.toLowerCase();

  const corpo = emailComXml({
    para,
    idMensagem: emailUnico("msg-feliz"),
    nomeDoAnexo: "nfe-do-mes.xml",
    xml: assinarParaTeste(
      nfeDeProducao(cliente.cnpj, randomInt(1e5, 9e7), "nota-18300-correta.xml"),
    ),
  });
  const aceito = await api.post("/api/v1/webhooks/email", {
    headers: cabecalhosAssinados({ segredo: SEGREDO_DO_EMAIL_DE_ENTRADA, para, corpo }),
    data: corpo,
  });
  expect(aceito.status(), await aceito.text()).toBe(200);

  // Ninguém do escritório clica em nada: o lote de e-mail nasce, o worker lê e o motor analisa.
  let loteId = "";
  await expect
    .poll(
      async () => {
        const lotes = await dados<Lote[]>(await api.get("/api/v1/lotes"));
        loteId = lotes.find((l) => l.origem === "email")?.id ?? "";
        return loteId;
      },
      { timeout: 60_000, message: "lote do e-mail" },
    )
    .not.toBe("");
  const [nota] = await esperarAnalise(api, loteId, cliente.id, 1);
  expect(nota!.resultado).toBe("conforme");
});

test("e-mail sem assinatura vai para a quarentena, a pessoa libera e a nota entra; Message-ID repetido não duplica; HMAC errado dá 403", async ({
  page,
  context,
}) => {
  const api = context.request;
  await prepararDono(api, {
    email: emailUnico("dono-email"),
    cnpj: gerarCnpj(),
    nome: "Escritório E-mail E2E",
  });
  const cliente = await cadastrarCliente(api, gerarCnpj(), "Cliente E-mail Ltda");

  const config = await dados<{ endereco: string; emailLigado: boolean }>(
    await api.get("/api/v1/entrada"),
  );
  expect(config.emailLigado).toBe(true);
  const para = config.endereco.toLowerCase();

  const corpo = emailComXml({
    para,
    idMensagem: emailUnico("msg"),
    nomeDoAnexo: "nota-do-mes.xml",
    xml: semAssinatura(nfeDe(cliente.cnpj)),
  });
  const entregar = (cabecalhos: Record<string, string>) =>
    api.post("/api/v1/webhooks/email", { headers: cabecalhos, data: corpo });
  const assinados = () =>
    cabecalhosAssinados({ segredo: SEGREDO_DO_EMAIL_DE_ENTRADA, para, corpo });

  // Assinatura HMAC errada, ou feita com outro segredo: 403 e nada entra.
  const errada = await entregar({
    ...assinados(),
    "x-conforma-assinatura": `sha256=${"0".repeat(64)}`,
  });
  expect(errada.status()).toBe(403);
  const outroSegredo = await entregar(
    cabecalhosAssinados({ segredo: "outro-segredo", para, corpo }),
  );
  expect(outroSegredo.status()).toBe(403);
  expect(await dados<Lote[]>(await api.get("/api/v1/lotes"))).toHaveLength(0);

  // E-mail certo: o servidor aceita e o worker leva o XML para a quarentena.
  const aceito = await entregar(assinados());
  expect(aceito.status(), await aceito.text()).toBe(200);

  await page.goto("/configuracoes/conexoes/quarentena");
  const linha = page.getByRole("row").filter({ hasText: "nota-do-mes.xml" });
  await expect(async () => {
    await page.reload();
    await expect(linha).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  await expect(linha.getByText("Sem assinatura", { exact: true })).toBeVisible();
  await expect(linha.getByText("E-mail de entrada")).toBeVisible();

  // O mesmo Message-ID de novo é aceito e ignorado: não nasce outro lote.
  const repetido = await entregar(assinados());
  expect(repetido.status()).toBe(200);
  const lotes = await dados<Lote[]>(await api.get("/api/v1/lotes"));
  expect(lotes.filter((l) => l.origem === "email")).toHaveLength(1);
  expect(await notasDoCliente(cliente.id)).toHaveLength(0);

  // A pessoa libera na tela e a nota entra no cliente.
  await linha.getByRole("button", { name: "Liberar" }).click();
  await expect(page.getByText("Nota liberada.")).toBeVisible();
  await expect
    .poll(async () => (await notasDoCliente(cliente.id)).length, { timeout: 60_000 })
    .toBe(1);
  await page.reload();
  await expect(page.getByText("A quarentena está vazia")).toBeVisible();
});

test("link de envio: o cliente manda um XML sem entrar e, depois de revogado, o link mostra a mensagem neutra", async ({
  page,
  context,
  browser,
}) => {
  await prepararDono(context.request, {
    email: emailUnico("dono-link"),
    cnpj: gerarCnpj(),
    nome: "Escritório Link E2E",
  });
  const cliente = await cadastrarCliente(context.request, gerarCnpj(), "Cliente Link Ltda");

  // A pessoa cria o link no detalhe do cliente; o endereço aparece só desta vez.
  await page.goto(`/clientes/${cliente.id}`);
  await page.getByRole("tab", { name: "Link de envio" }).click();
  await page.getByRole("button", { name: "Criar link" }).click();
  const endereco = await page.getByLabel("Endereço do link").inputValue();
  expect(endereco).toMatch(/\/enviar\/[A-Za-z0-9_-]{43}$/);
  const caminho = new URL(endereco).pathname;

  // Quem recebe o link abre sem sessão nenhuma.
  const visitante = await browser.newContext({ baseURL: "http://localhost:3000", locale: "pt-BR" });
  try {
    await visitante.route("**/turnstile/v0/api.js*", (rota) =>
      rota.fulfill({
        contentType: "application/javascript",
        body: `window.turnstile = { render(_e, o) { setTimeout(() => o.callback("XXXX.DUMMY.TOKEN.XXXX"), 30); return "e2e"; }, remove() {} };`,
      }),
    );
    const publica = await visitante.newPage();
    await publica.goto(caminho);
    await expect(
      publica.getByText("Escritório Link E2E pediu as suas notas do mês."),
    ).toBeVisible();

    // No servidor de desenvolvimento a página pode receber o arquivo antes de hidratar: repete até a lista aparecer.
    const nota = {
      name: "nota.xml",
      mimeType: "text/xml",
      buffer: Buffer.from(nfeAssinadaDe(cliente.cnpj)),
    };
    await expect(async () => {
      await publica.locator('input[type="file"]').setInputFiles(nota);
      await expect(publica.getByText("1 arquivo escolhido")).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await publica.getByRole("button", { name: "Enviar as notas" }).click();
    await expect(publica.getByRole("heading", { name: "Recebemos 1 arquivo" })).toBeVisible();

    // O worker lê o lote do link e a nota entra no cliente certo.
    await expect
      .poll(async () => (await notasDoCliente(cliente.id)).length, { timeout: 60_000 })
      .toBe(1);

    // A pessoa revoga pelo detalhe do cliente.
    await page.reload();
    await page.getByRole("tab", { name: "Link de envio" }).click();
    await page.getByRole("button", { name: "Revogar" }).click();
    await page.getByRole("button", { name: "Sim, revogar" }).click();
    await expect(page.getByText("Revogado", { exact: true })).toBeVisible();

    // Revogado, o link mostra a mensagem neutra e nenhum nome de escritório.
    await publica.goto(caminho);
    await expect(publica.getByText("Ele pode ter vencido ou sido cancelado.")).toBeVisible();
    await expect(publica.getByText("Escritório Link E2E")).toHaveCount(0);
  } finally {
    await visitante.close();
  }
});
