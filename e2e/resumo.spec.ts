import { execFileSync } from "node:child_process";
import { diaDeBrasilia, ehDiaUtil } from "../packages/dominio/src/resumo/index.ts";
import type { APIRequestContext } from "@playwright/test";
import { dados, pedirEscrita } from "./apoio/api.ts";
import { gerarCnpj } from "./apoio/dados.ts";
import {
  SONDA,
  comSonda,
  escritorioComCliente,
  esperarAnalise,
  importarLote,
  nfeDeProducao,
  pessoaDoEscritorio,
} from "./apoio/onda-3.ts";
import { dispararRotina } from "./apoio/supabase.ts";
import { expect, test } from "./apoio/teste.ts";

/** Lê o banco local pelo contêiner, só com SELECT. */
function consultar(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", "supabase_db_conforma", "psql", "-U", "postgres", "-At", "-c", sql],
    { encoding: "utf8" },
  ).trim();
}

const PADROES_DA_SONDA = [
  SONDA.cpf,
  SONDA.cpfMascarado,
  SONDA.nome,
  SONDA.descricao,
  SONDA.razaoSocialDeMei,
];

type Resumo = {
  dia: string;
  papel: string;
  vazio: boolean;
  lista: { rotulo: string; href: string }[];
  texto: { texto: string; origem: string } | null;
};

async function meuId(api: APIRequestContext): Promise<string> {
  const eu = await dados<{ usuario: { id: string } }>(await api.get("/api/v1/eu"));
  return eu.usuario.id;
}

async function resumoDe(api: APIRequestContext): Promise<Resumo> {
  const r = await api.get("/api/v1/resumo");
  expect(r.status(), await r.text()).toBe(200);
  return dados<Resumo>(r);
}

/** Cadastra um cliente com nome próprio, entrega ao responsável e manda seis notas com erro de CBS. */
async function clienteComNotas(
  dono: APIRequestContext,
  nome: string,
  responsavelId: string | null,
  primeiro: number,
) {
  const cnpj = gerarCnpj();
  const criado = await pedirEscrita(dono, "POST", "/api/v1/clientes", {
    cnpj,
    razaoSocial: nome,
    origem: "manual",
    ...(responsavelId ? { responsavelId } : {}),
  });
  expect(criado.status(), await criado.text()).toBe(201);
  const cliente = await dados<{ id: string }>(criado);
  const xmls = Array.from({ length: 6 }, (_, i) =>
    comSonda(nfeDeProducao(cnpj, primeiro + i, "nota-18301-cbs-errada.xml")),
  );
  const lote = await importarLote(
    dono,
    xmls.map((xml, i) => ({ nome: `n-${i}.xml`, xml })),
  );
  await esperarAnalise(dono, lote, cliente.id, xmls.length);
}

test("duas analistas veem cada uma o resumo dos próprios clientes, e a lista leva à fila certa", async ({
  page,
  browser,
  context,
}) => {
  const dono = context.request;
  await escritorioComCliente(dono, "resumo");

  const contextoDaAna = await pessoaDoEscritorio(browser, dono, "analista");
  const contextoDoBeto = await pessoaDoEscritorio(browser, dono, "analista");
  try {
    const ana = contextoDaAna.request;
    const beto = contextoDoBeto.request;
    await clienteComNotas(dono, "Padaria da Ana Resumo Ltda", await meuId(ana), 92_001);
    await clienteComNotas(dono, "Oficina do Beto Resumo Ltda", await meuId(beto), 92_101);
    await clienteComNotas(dono, "Mercado Sem Dono Resumo Ltda", null, 92_201);

    // Pela API: cada uma vê só o que é dela, e o dono vê os clientes dele e os sem responsável.
    const daAna = await resumoDe(ana);
    expect(daAna.vazio).toBe(false);
    expect(daAna.papel).toBe("analista");
    expect(daAna.lista.map((i) => i.rotulo).join("\n")).toContain("Padaria da Ana Resumo Ltda");
    expect(daAna.lista.map((i) => i.rotulo).join("\n")).not.toContain("Oficina do Beto");
    expect(daAna.lista[0]!.href).toBe("/pendencias?responsavel=eu");

    const doBeto = await resumoDe(beto);
    expect(doBeto.lista.map((i) => i.rotulo).join("\n")).toContain("Oficina do Beto Resumo Ltda");
    expect(doBeto.lista.map((i) => i.rotulo).join("\n")).not.toContain("Padaria da Ana");

    const doDono = await resumoDe(dono);
    expect(doDono.papel).toBe("dono");
    const rotulosDoDono = doDono.lista.map((i) => i.rotulo).join("\n");
    expect(rotulosDoDono).toContain("Mercado Sem Dono Resumo Ltda");
    expect(rotulosDoDono).not.toContain("Padaria da Ana");
    expect(rotulosDoDono).not.toContain("Oficina do Beto");
    expect(doDono.lista[0]!.href).toBe("/pendencias");

    // Na tela da Ana: o item do menu, a lista e o link que leva à pendência do cliente dela.
    const paginaDaAna = await contextoDaAna.newPage();
    await paginaDaAna.goto("/painel");
    await paginaDaAna.getByRole("link", { name: "Resumo de hoje" }).click();
    await expect(
      paginaDaAna.getByRole("heading", { name: "Resumo de hoje", level: 1 }),
    ).toBeVisible();
    const link = paginaDaAna.getByRole("link", { name: /Padaria da Ana Resumo Ltda/ });
    await expect(link).toBeVisible();
    await expect(paginaDaAna.getByText(/Oficina do Beto/)).toHaveCount(0);
    await link.click();
    await expect(paginaDaAna).toHaveURL(/\/pendencias\?.*clienteId=/);

    // O dono da primeira página (a do teste) não é a Ana: também abre a própria tela.
    await page.goto("/resumo");
    await expect(page.getByRole("heading", { name: "Resumo de hoje", level: 1 })).toBeVisible();
  } finally {
    await contextoDaAna.close();
    await contextoDoBeto.close();
  }
});

test("a pessoa desliga o e-mail, e o WhatsApp não liga sem o WhatsApp do escritório nem sem o código", async ({
  page,
  context,
}) => {
  await escritorioComCliente(context.request, "resumo-preferencias");
  await page.goto("/configuracoes/resumo");
  await expect(page.getByLabel(/Receber o resumo por e-mail/)).toBeChecked();

  // O número não entra mais por aqui: a API recusa o corpo antigo e nada é gravado.
  const antigo = await pedirEscrita(context.request, "PUT", "/api/v1/resumo/preferencias", {
    emailLigado: true,
    whatsapp: { telefone: "+5531999990000", aceite: true },
  });
  expect(antigo.status()).toBe(400);

  // Escritório novo, sem WhatsApp conectado: a tela avisa e o pedido de código é recusado.
  await expect(page.getByText(/O WhatsApp do escritório não está conectado/)).toBeVisible();
  await expect(page.getByLabel("Seu número com DDD")).toHaveCount(0);
  const pedido = await pedirEscrita(context.request, "POST", "/api/v1/resumo/whatsapp/codigo", {
    telefone: "+5531999990000",
  });
  expect(pedido.status()).toBe(422);

  await page.getByLabel(/Receber o resumo por e-mail/).uncheck();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Pronto, a sua escolha foi salva.")).toBeVisible();

  const salvo = await dados<{ emailLigado: boolean; whatsappTelefone: string | null }>(
    await context.request.get("/api/v1/resumo/preferencias"),
  );
  expect(salvo).toMatchObject({ emailLigado: false, whatsappTelefone: null });
});

test("a sonda de LGPD (CPF, nome, descrição e razão social) não aparece no resumo nem na tabela do texto", async ({
  context,
}) => {
  const dono = context.request;
  const { cliente, cnpj } = await escritorioComCliente(dono, "resumo-sonda");
  const xmls = Array.from({ length: 6 }, (_, i) =>
    comSonda(nfeDeProducao(cnpj, 93_001 + i, "nota-18301-cbs-errada.xml")),
  );
  const lote = await importarLote(
    dono,
    xmls.map((xml, i) => ({ nome: `n-${i}.xml`, xml })),
  );
  await esperarAnalise(dono, lote, cliente.id, xmls.length);
  const trocou = await pedirEscrita(dono, "PATCH", `/api/v1/clientes/${cliente.id}`, {
    razaoSocial: `${SONDA.razaoSocialDeMei} ${SONDA.cpf}`,
  });
  expect(trocou.status(), await trocou.text()).toBe(200);

  const resumo = await resumoDe(dono);
  const resposta = JSON.stringify(resumo);
  for (const padrao of PADROES_DA_SONDA) expect(resposta).not.toContain(padrao);

  // O worker escreve o texto só em dia útil (a rotina nem consulta o banco no fim de semana).
  if (!ehDiaUtil(diaDeBrasilia(new Date()))) return;
  await dispararRotina("resumo_da_manha");
  await expect
    .poll(() => Number(consultar("select count(*) from public.resumo_da_manha")), {
      timeout: 60_000,
    })
    .toBeGreaterThan(0);
  for (const padrao of PADROES_DA_SONDA) {
    const achou = consultar(
      `select count(*) from public.resumo_da_manha t where t::text ilike '%${padrao}%'`,
    );
    expect(Number(achou), `resumo_da_manha: ${padrao.length} caracteres`).toBe(0);
    const naMensagem = consultar(
      `select count(*) from public.mensagem m where m::text ilike '%${padrao}%' and m.tipo = 'resumo_manha'`,
    );
    expect(Number(naMensagem), `mensagem: ${padrao.length} caracteres`).toBe(0);
  }
});

test("o link do e-mail pede confirmação e só desliga o e-mail depois do clique", async ({
  browser,
}) => {
  const contexto = await browser.newContext();
  try {
    const pagina = await contexto.newPage();
    // Token que nunca existiu: a página abre, o clique responde que o link venceu e nada quebra.
    await pagina.goto(`/descadastro?token=${"x".repeat(43)}`);
    await expect(pagina.getByRole("heading", { name: "Resumo da manhã" })).toBeVisible();
    await pagina.getByRole("button", { name: /Parar de receber o resumo/ }).click();
    await expect(pagina.getByText(/já foi usado ou venceu/)).toBeVisible();

    await pagina.goto("/descadastro");
    await expect(pagina.getByText(/link está incompleto/)).toBeVisible();
  } finally {
    await contexto.close();
  }
});
