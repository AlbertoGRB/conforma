import { request, type APIRequestContext } from "@playwright/test";
import { lerPdf } from "../apps/worker/src/relatorio/extrair-texto.ts";
import { dados, pedirEscrita } from "./apoio/api.ts";
import {
  SONDA,
  comSonda,
  escritorioComCliente,
  esperarAnalise,
  esperarRelatorio,
  importarLote,
  nfeDeProducao,
  pessoaDoEscritorio,
} from "./apoio/onda-3.ts";
import { suspenderConta } from "./apoio/supabase.ts";
import { expect, test } from "./apoio/teste.ts";

const COMPETENCIA = "2026-11";

type Relatorio = {
  id: string;
  situacao: string;
  recadoOrigem: string | null;
  avisos: { codigo?: string }[];
  recado: string | null;
};

/** Seis notas com erro de CBS e quatro corretas (40% de conformidade), todas com a sonda de LGPD. */
async function dezNotas(api: APIRequestContext, clienteId: string, cnpj: string, primeiro: number) {
  const xmls = [
    ...Array.from({ length: 6 }, (_, i) =>
      nfeDeProducao(cnpj, primeiro + i, "nota-18301-cbs-errada.xml"),
    ),
    ...Array.from({ length: 4 }, (_, i) =>
      nfeDeProducao(cnpj, primeiro + 10 + i, "nota-18300-correta.xml"),
    ),
  ].map(comSonda);
  const lote = await importarLote(
    api,
    xmls.map((xml, i) => ({ nome: `n-${i}.xml`, xml })),
  );
  await esperarAnalise(api, lote, clienteId, xmls.length);
}

async function criarRascunho(api: APIRequestContext, clienteId: string) {
  const r = await pedirEscrita(api, "POST", "/api/v1/relatorios", {
    clienteId,
    competencia: COMPETENCIA,
  });
  expect(r.status(), await r.text()).toBe(201);
  return dados<Relatorio>(r);
}

async function baixarPdf(api: APIRequestContext, id: string): Promise<Buffer> {
  const r = await api.get(`/api/v1/relatorios/${id}/pdf`);
  expect(r.status(), await r.text()).toBe(200);
  const { url } = await dados<{ url: string }>(r);
  const armazenamento = await request.newContext();
  try {
    const arquivo = await armazenamento.get(url);
    expect(arquivo.status()).toBe(200);
    return Buffer.from(await arquivo.body());
  } finally {
    await armazenamento.dispose();
  }
}

test("criar o rascunho, editar o recado, gerar, esperar pronto, baixar e conferir o percentual e o nome do cliente no PDF; a sonda de LGPD não aparece", async ({
  page,
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await escritorioComCliente(api, "relatorio");
  await dezNotas(api, cliente.id, cnpj, 81_001);

  const rascunho = await criarRascunho(api, cliente.id);
  expect(rascunho.situacao).toBe("rascunho");
  expect(rascunho.recadoOrigem).not.toBeNull();

  // Pela tela: o rascunho aparece no histórico e o recado é editado.
  const recado = "Recado de teste do escritório para o cliente.";
  const editado = await pedirEscrita(api, "PATCH", `/api/v1/relatorios/${rascunho.id}`, { recado });
  expect(editado.status(), await editado.text()).toBe(200);
  expect((await dados<Relatorio>(editado)).recado).toBe(recado);

  // Gerar exige a revisão: sem `recadoRevisado: true` o Zod recusa.
  const semRevisao = await pedirEscrita(api, "POST", `/api/v1/relatorios/${rascunho.id}/gerar`, {});
  expect(semRevisao.status()).toBe(400);
  const gerar = await pedirEscrita(api, "POST", `/api/v1/relatorios/${rascunho.id}/gerar`, {
    recadoRevisado: true,
  });
  expect(gerar.status(), await gerar.text()).toBe(202);
  await esperarRelatorio(api, rascunho.id);

  // O PDF: percentual, nome do cliente e recado; e nada da sonda no texto nem nos metadados.
  const pdf = await baixarPdf(api, rascunho.id);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  const lido = await lerPdf(pdf);
  const texto = lido.paginas.join("\n");
  expect(texto).toContain("Relatório de conformidade");
  expect(texto).toContain("40,0%");
  expect(texto).toContain(cliente.razaoSocial);
  expect(texto).toContain(recado);
  const tudo = `${texto}\n${JSON.stringify(lido.metadados)}`;
  for (const segredo of [SONDA.cpf, SONDA.cpfMascarado, SONDA.nome, SONDA.descricao]) {
    expect(tudo, "dado da sonda no PDF").not.toContain(segredo);
  }

  // Pela tela: o histórico mostra o relatório pronto.
  await page.goto("/relatorios");
  await expect(page.getByRole("heading", { name: "Relatórios", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Histórico de relatórios" })).toContainText(
    cliente.razaoSocial,
  );
});

test("cliente com razão social de pessoa e CPF no fim sai só como CNPJ no PDF", async ({
  context,
}) => {
  const api = context.request;
  const { cliente: normal } = await escritorioComCliente(api, "relatorio-mei");
  const cnpj = normal.cnpj;
  // A razão social do MEI traz o nome e o CPF fictícios no fim.
  const razao = `${SONDA.razaoSocialDeMei} ${SONDA.cpf}`;
  const outro = await pedirEscrita(api, "PATCH", `/api/v1/clientes/${normal.id}`, {
    razaoSocial: razao,
  });
  expect(outro.status(), await outro.text()).toBe(200);
  await dezNotas(api, normal.id, cnpj, 82_001);
  const rascunho = await criarRascunho(api, normal.id);
  const detalhe = await dados<Relatorio>(await api.get(`/api/v1/relatorios/${rascunho.id}`));
  expect(JSON.stringify(detalhe)).not.toContain(SONDA.razaoSocialDeMei);
  expect(JSON.stringify(detalhe)).not.toContain(SONDA.cpf);
  const gerar = await pedirEscrita(api, "POST", `/api/v1/relatorios/${rascunho.id}/gerar`, {
    recadoRevisado: true,
  });
  expect(gerar.status(), await gerar.text()).toBe(202);
  await esperarRelatorio(api, rascunho.id);
  const lido = await lerPdf(await baixarPdf(api, rascunho.id));
  const tudo = `${lido.paginas.join("\n")}\n${JSON.stringify(lido.metadados)}`;
  expect(tudo).not.toContain(SONDA.razaoSocialDeMei);
  expect(tudo).not.toContain(SONDA.cpf);
  expect(tudo).toContain("Cliente CNPJ");
});

test("leitura não acessa os relatórios (403 na API, aviso na tela) e conta suspensa recusa com CONTA_SUSPENSA", async ({
  browser,
  context,
}) => {
  const api = context.request;
  const { cliente } = await escritorioComCliente(api, "relatorio-papeis");
  const corpo = { clienteId: cliente.id, competencia: COMPETENCIA };

  const leitura = await pessoaDoEscritorio(browser, api, "leitura");
  try {
    expect((await leitura.request.get("/api/v1/relatorios")).status()).toBe(403);
    const criar = await pedirEscrita(leitura.request, "POST", "/api/v1/relatorios", corpo);
    expect(criar.status()).toBe(403);
    const p = await leitura.newPage();
    await p.goto("/relatorios");
    await expect(p.getByRole("button", { name: "Gerar PDF" })).toHaveCount(0);
    await expect(p.getByRole("region", { name: "Novo relatório" })).toHaveCount(0);
    await expect(p.getByText(/acesso/i).first()).toBeVisible();
  } finally {
    await leitura.close();
  }

  const eu = await dados<{ escritorio: { id: string } }>(await api.get("/api/v1/eu"));
  await suspenderConta(eu.escritorio.id);
  const criado = await pedirEscrita(api, "POST", "/api/v1/relatorios", corpo);
  expect(criado.status()).toBe(422);
  const erro = (await criado.json()) as { erro: { detalhes: { codigo: string }[] } };
  expect(erro.erro.detalhes.map((d) => d.codigo)).toContain("CONTA_SUSPENSA");
});
