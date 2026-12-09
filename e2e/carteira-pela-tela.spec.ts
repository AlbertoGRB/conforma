import { readFileSync } from "node:fs";
import type { APIRequestContext, Page } from "@playwright/test";
import { dados, pedirEscrita, prepararDono } from "./apoio/api.ts";
import { emailUnico, gerarCnpj } from "./apoio/dados.ts";
import {
  esperarAnalise,
  importarLote,
  listarCausas,
  nfeDeProducao,
  pessoaDoEscritorio,
  type NotaDaLista,
} from "./apoio/onda-3.ts";
import { expect, test } from "./apoio/teste.ts";

type Cliente = { id: string; cnpj: string; razaoSocial: string };

const AXE = readFileSync(
  new URL("../apps/web/node_modules/axe-core/axe.min.js", import.meta.url),
  "utf8",
);

/** Escritório novo com um cliente e seis NF-e do mesmo erro de CBS, já analisadas pelo worker. */
async function escritorioComSeisNotas(
  api: APIRequestContext,
  rotulo: string,
  primeiro: number,
  { outraCausa = false } = {},
) {
  await prepararDono(api, {
    email: emailUnico(`dono-${rotulo}`),
    cnpj: gerarCnpj(),
    nome: `Escritório ${rotulo} E2E`,
  });
  const cnpj = gerarCnpj();
  const resposta = await pedirEscrita(api, "POST", "/api/v1/clientes", {
    cnpj,
    razaoSocial: `Empresa Teste ${rotulo} Ltda`,
    origem: "manual",
  });
  expect(resposta.status(), await resposta.text()).toBe(201);
  const cliente = await dados<Cliente>(resposta);
  const xmls = Array.from({ length: 6 }, (_, i) =>
    nfeDeProducao(cnpj, primeiro + i, "nota-18301-cbs-errada.xml"),
  );
  // Uma sétima nota com outro erro (um centavo) mantém a lista com causa depois de baixar a primeira.
  const todas = outraCausa
    ? [...xmls, nfeDeProducao(cnpj, primeiro + 10, "nota-18307-um-centavo.xml")]
    : xmls;
  const loteId = await importarLote(
    api,
    todas.map((xml, i) => ({ nome: `nota-${i}.xml`, xml })),
  );
  const notas: NotaDaLista[] = await esperarAnalise(api, loteId, cliente.id, todas.length);
  const chaves = xmls.map((x) => /Id="NFe(\d{44})"/.exec(x)![1]!);
  // A amostra tem data de emissão fixa e as telas abrem no mês corrente: quem confere número pede o mês das notas.
  const competencia = /<dhEmi>(\d{4}-\d{2})/.exec(xmls[0]!)![1]!;
  return { cliente, notas, chaves, competencia };
}

async function violacoesDoAxe(page: Page) {
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: () => Promise<{ violations: unknown[] }> } })
      .axe;
    const r = await axe.run();
    return (r.violations as { id: string; impact: string; nodes: unknown[] }[]).map((v) => ({
      regra: v.id,
      impacto: v.impact,
      nos: v.nodes.length,
    }));
  });
}

const campoDeBusca = (page: Page) => page.locator('input[role="combobox"]');

/** Ctrl+K antes de a página hidratar é perdido: repete até o campo de busca abrir com o foco. */
async function abrirABusca(page: Page) {
  await expect(async () => {
    if (!(await campoDeBusca(page).isVisible())) await page.keyboard.press("Control+k");
    await expect(campoDeBusca(page)).toBeFocused({ timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
}

test("depois do login a pessoa cai em /painel", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill("dono@aurora.test");
  await page.getByLabel("Senha", { exact: true }).fill("aurora-local-2026");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByRole("heading", { name: "Painel", level: 1 })).toBeVisible();
});

test("pendências: seis notas, uma causa; resolver, desfazer e ignorar com motivo, tudo pela tela", async ({
  page,
  context,
}) => {
  const { cliente } = await escritorioComSeisNotas(context.request, "pendencias", 61_001, {
    outraCausa: true,
  });
  await page.goto("/pendencias");
  await expect(page.getByRole("heading", { name: "Pendências", level: 1 })).toBeVisible();

  // Uma causa só, e o cartão diz que um ajuste resolve as seis.
  const lista = page.getByRole("list", { name: "Causas abertas" });
  await expect(lista.getByRole("listitem")).toHaveCount(2);
  const causa = lista.getByRole("listitem").filter({ hasText: "1 ajuste resolve 6 notas" });
  await expect(causa).toHaveCount(1);
  await expect(causa).toContainText(cliente.razaoSocial);

  // Resolver: a causa sai da fila e o aviso oferece desfazer.
  await causa.getByRole("button", { name: "Marcar como resolvida" }).click();
  await expect(page.getByText(/6 notas de .* marcadas como resolvidas/)).toBeVisible();
  await expect(lista.getByRole("listitem")).toHaveCount(1);
  expect(await listarCausas(context.request, "corrigida")).toHaveLength(1);

  // Desfazer: a causa volta com as seis notas.
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(lista.getByRole("listitem")).toHaveCount(2);
  expect(await listarCausas(context.request)).toHaveLength(2);

  // Ignorar exige motivo: o botão fica desligado até a escolha.
  await causa.getByRole("button", { name: "Ignorar…" }).click();
  const dialogo = page.getByRole("dialog", { name: "Por que ignorar?" });
  await expect(dialogo.getByRole("button", { name: "Ignorar", exact: true })).toBeDisabled();
  await dialogo.getByLabel("O escritório aceita este risco").check();
  await dialogo.getByRole("button", { name: "Ignorar", exact: true }).click();
  await expect(page.getByText(/6 notas ignoradas de .*O motivo ficou registrado/)).toBeVisible();
  const ignoradas = await listarCausas(context.request, "ignorada");
  expect(ignoradas).toHaveLength(1);
  expect(await listarCausas(context.request)).toHaveLength(1);
  expect(ignoradas[0]).toMatchObject({ notasTotal: 6 });
});

test("busca: Ctrl+K abre, acha o cliente por texto e a nota por chave colada, só pelo teclado", async ({
  page,
  context,
}) => {
  const { cliente, chaves } = await escritorioComSeisNotas(context.request, "busca", 62_001);
  await page.goto("/pendencias");
  await expect(page.getByRole("heading", { name: "Pendências", level: 1 })).toBeVisible();

  // Por texto: o nome do cliente.
  await abrirABusca(page);
  const campo = campoDeBusca(page);
  await page.keyboard.type("Teste busca");
  const opcao = page.getByRole("option", { name: new RegExp(cliente.razaoSocial) });
  await expect(opcao.first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(campo).toHaveCount(0);

  // Por chave colada: a chave inteira só vai no corpo do POST, nunca na URL.
  const urlsDaBusca: string[] = [];
  page.on("request", (r) => urlsDaBusca.push(r.method() + " " + r.url()));
  await abrirABusca(page);
  await page.keyboard.insertText(chaves[2]!);
  await expect(page.getByRole("option", { name: /Nota encontrada: NF-e .*, de / })).toBeVisible();
  expect(urlsDaBusca.filter((u) => u.includes(chaves[2]!))).toEqual([]);
  expect(urlsDaBusca.some((u) => u.startsWith("POST ") && u.includes("/api/v1/notas/buscar"))).toBe(
    true,
  );
  // O teclado confirma e a tela abre a nota.
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/notas\/[0-9a-f-]{36}/);
});

test("busca por chave de outra nota inexistente diz a mesma frase e não vaza nada", async ({
  page,
  context,
}) => {
  await escritorioComSeisNotas(context.request, "busca-nula", 63_001);
  await page.goto("/pendencias");
  await abrirABusca(page);
  await page.keyboard.insertText("3526110000000000019955001999999999100000000".padEnd(44, "0"));
  await expect(page.getByText("Nenhuma nota com essa chave neste escritório")).toBeVisible();
});

test("Simples: informar a atividade e a alíquota, salvar e conferir as notas de novo", async ({
  page,
  context,
}) => {
  const { cliente } = await escritorioComSeisNotas(context.request, "simples", 64_001);
  await page.goto(`/clientes/${cliente.id}?aba=simples`);
  const aba = page.getByRole("tab", { name: "Simples" });
  if (await aba.isVisible()) await aba.click();
  // O catálogo de atividades chega depois: até lá o campo é um texto livre.
  const atividade = page.getByRole("combobox", { name: "Atividade" });
  await expect(atividade).toBeVisible();
  await atividade.selectOption({ index: 1 });
  await page.getByRole("button", { name: "Adicionar competência" }).click();
  await page.getByLabel("Competência 1").fill("2026-11");
  await page.getByLabel("IBS (%) 1").fill("0,10");
  await page.getByLabel("CBS (%) 1").fill("0,90");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Simples salvo")).toBeVisible();

  // O que foi salvo volta pela API.
  const salvo = await dados<{ cAtivSN: string | null; aliquotas: { competencia: string }[] }>(
    await context.request.get(`/api/v1/clientes/${cliente.id}/simples`),
  );
  expect(salvo.cAtivSN).toMatch(/^\d{2}$/);
  expect(salvo.aliquotas.map((a) => a.competencia)).toEqual(["2026-11"]);

  // Conferir de novo enfileira as seis notas.
  await page.getByRole("button", { name: "Conferir as notas de novo" }).click();
  await expect(page.getByText("6 notas foram enviadas para conferir")).toBeVisible();
});

test("leitura: vê as pendências sem os botões de escrita e sem Relatórios no menu; o 403 vale na API", async ({
  browser,
  context,
}) => {
  const { cliente } = await escritorioComSeisNotas(context.request, "leitura", 65_001);
  const contexto = await pessoaDoEscritorio(browser, context.request, "leitura");
  try {
    const page = await contexto.newPage();
    await page.goto("/pendencias");
    const lista = page.getByRole("list", { name: "Causas abertas" });
    await expect(lista.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByText("O seu acesso é só de leitura.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Marcar como resolvida" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ignorar…" })).toHaveCount(0);
    const menu = page.getByRole("navigation", { name: "Menu principal" });
    await expect(menu.getByRole("link", { name: "Pendências" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Relatórios" })).toHaveCount(0);

    // Chamada forçada: 403 e a causa continua aberta.
    const causaId = (await listarCausas(context.request))[0]!.id;
    const forcada = await pedirEscrita(
      contexto.request,
      "POST",
      `/api/v1/causas/${causaId}/corrigir`,
      {},
    );
    expect(forcada.status()).toBe(403);
    expect(await listarCausas(context.request)).toHaveLength(1);
    expect(cliente.id).toBeTruthy();
  } finally {
    await contexto.close();
  }
});

async function graves(page: Page, caminho: string, titulo: string) {
  await page.goto(caminho);
  await expect(page.getByRole("heading", { name: titulo, level: 1 })).toBeVisible();
  await expect(page.getByText(/Carregando/)).toHaveCount(0);
  if (caminho === "/pendencias") await expect(page.getByRole("listitem").first()).toBeVisible();
  return (await violacoesDoAxe(page)).filter(
    (v) => v.impacto === "serious" || v.impacto === "critical",
  );
}

test("axe-core: Pendências não tem violação séria ou crítica", async ({ page, context }) => {
  await escritorioComSeisNotas(context.request, "axe-pend", 66_001);
  expect(await graves(page, "/pendencias", "Pendências")).toEqual([]);
});

test("axe-core: Clientes não tem violação séria ou crítica", async ({ page, context }) => {
  await escritorioComSeisNotas(context.request, "axe-cli", 66_101);
  expect(await graves(page, "/clientes", "Clientes")).toEqual([]);
});

test("axe-core: o detalhe do cliente não tem violação séria ou crítica", async ({
  page,
  context,
}) => {
  const { cliente } = await escritorioComSeisNotas(context.request, "axe-det", 66_201);
  expect(await graves(page, `/clientes/${cliente.id}`, cliente.razaoSocial)).toEqual([]);
});

test("axe-core: o Painel não tem violação séria ou crítica", async ({ page, context }) => {
  await escritorioComSeisNotas(context.request, "axe-painel", 67_001);
  await page.goto("/painel");
  await expect(page.getByRole("heading", { name: "Painel", level: 1 })).toBeVisible();
  await expect(page.getByText(/Carregando/)).toHaveCount(0);
  const graves = (await violacoesDoAxe(page)).filter(
    (v) => v.impacto === "serious" || v.impacto === "critical",
  );
  expect(graves).toEqual([]);
});

test("painel, clientes e detalhe do cliente mostram os números do pipeline real", async ({
  page,
  context,
}) => {
  const { cliente, competencia } = await escritorioComSeisNotas(context.request, "painel", 68_001);
  await page.goto("/painel");
  const numeros = page.getByRole("region", { name: "Números do mês" });
  await expect(numeros).toBeVisible();
  // O painel só é útil se os números chegam: erro de servidor vira o estado de erro da tela.
  await expect(numeros.getByRole("button", { name: /Tentar de novo/ })).toHaveCount(0);

  await page.goto(`/clientes?competencia=${competencia}`);
  const tabela = page.getByRole("table", { name: "Clientes do escritório" });
  const linha = tabela.getByRole("row").filter({ hasText: cliente.razaoSocial });
  await expect(linha).toBeVisible();
  // Terceira coluna, "Notas conferidas": o CNPJ aleatório na mesma linha pode ter um 6.
  await expect(linha.getByRole("cell").nth(2)).toHaveText("6");
});

test("o menu lateral fica na tela quando a página rola até o fim", async ({ page, context }) => {
  await escritorioComSeisNotas(context.request, "menu-fixo", 70_001);
  await page.goto("/painel");
  await expect(page.getByRole("region", { name: "Números do mês" })).toBeVisible();
  await expect(page.getByText(/Carregando/)).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  // Sem rolagem o teste passaria à toa: a página precisa ter descido.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  await expect(menu.getByRole("link", { name: "Painel" })).toBeInViewport();
  await expect(page.getByRole("link", { name: "Conforma, ir para o painel" })).toBeInViewport();
});

test("logado, Ferramentas no menu abre a tela dentro do sistema, sem o convite de teste grátis", async ({
  page,
  context,
}) => {
  await prepararDono(context.request, {
    email: emailUnico("dono-ferramentas"),
    cnpj: gerarCnpj(),
    nome: "Escritório ferramentas E2E",
  });
  await page.goto("/painel");
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  await menu.getByRole("link", { name: "Ferramentas" }).click();
  await expect(page).toHaveURL(/\/caixa-de-ferramentas$/);
  await expect(page.getByRole("heading", { name: "Ferramentas", level: 1 })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Ferramentas" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("heading", { name: "Consulta de classificação" })).toBeVisible();
  // A faixa da conta em teste fala de "teste grátis"; o que não pode aparecer é o convite da página pública.
  await expect(page.getByRole("link", { name: "Começar o teste grátis" })).toHaveCount(0);
  await expect(page.getByText("Confira todas as notas da carteira")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Entrar no Conforma" })).toHaveCount(0);
});

test("resolver a única causa mantém o aviso com Desfazer na tela", async ({ page, context }) => {
  await escritorioComSeisNotas(context.request, "ultima", 69_001);
  await page.goto("/pendencias");
  await page.getByRole("button", { name: "Marcar como resolvida" }).click();
  await expect(page.getByRole("button", { name: "Desfazer" })).toBeVisible();
});
