import { dados, pedirEscrita } from "./apoio/api.ts";
import {
  escritorioComCliente,
  esperarAnalise,
  importarLote,
  nfeDaRejeicao1091,
  pessoaDoEscritorio,
} from "./apoio/onda-3.ts";
import { expect, test } from "./apoio/teste.ts";
import { ORIGEM } from "./apoio/api.ts";
import type { APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";

/** O POST /avisos exige `Idempotency-Key`. */
const postarAviso = (api: APIRequestContext, corpo: unknown) =>
  api.fetch("/api/v1/avisos", {
    method: "POST",
    headers: { origin: ORIGEM, "idempotency-key": randomUUID() },
    data: corpo,
  });

type Aviso = { id: string; situacao: string; origemDoTexto: string; editado: boolean };

test("avisar o cliente: texto da reserva (IA desligada), edição, envio e o aviso vira na_fila", async ({
  page,
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await escritorioComCliente(api, "aviso");
  const contato = await pedirEscrita(api, "POST", `/api/v1/clientes/${cliente.id}/contatos`, {
    nome: "Contato Teste Aviso",
    email: "contato.aviso@e2e.test",
    canalPreferido: "email",
  });
  expect(contato.status(), await contato.text()).toBe(201);
  const lote = await importarLote(api, [{ nome: "n.xml", xml: nfeDaRejeicao1091(cnpj, 73_001) }]);
  const [nota] = await esperarAnalise(api, lote, cliente.id, 1);

  // Da nota para o aviso.
  await page.goto(`/notas/${nota!.id}`);
  await page.getByRole("link", { name: "Avisar o cliente" }).click();
  await expect(page).toHaveURL(new RegExp(`/clientes/${cliente.id}/avisar`));
  await expect(page.getByRole("heading", { name: "O que entra na mensagem" })).toBeVisible();
  await page.getByLabel("Contato Teste Aviso").check();
  await page.getByLabel("E-mail", { exact: true }).check();
  await page.getByRole("button", { name: "Preparar mensagem" }).click();

  // Sem IA ligada, o texto é o padrão (reserva).
  await expect(page.getByText("Texto padrão")).toBeVisible();
  const texto = page.getByLabel("Texto da mensagem");
  await expect(texto).not.toBeEmpty();
  await texto.fill((await texto.inputValue()) + " Fico à disposição para ajudar no ajuste.");
  await expect(page.getByText("Texto editado")).toBeVisible();
  await page.getByRole("button", { name: "Enviar", exact: true }).click();

  // O acompanhamento começa no pedido e vira "Na fila" depois que o worker cria a mensagem.
  let aviso: Aviso | undefined;
  await expect
    .poll(
      async () => {
        const r = await api.get("/api/v1/avisos", { params: { clienteId: cliente.id } });
        aviso = ((await r.json()) as { dados: Aviso[] }).dados[0];
        return aviso?.situacao ?? "pedido";
      },
      { timeout: 60_000, message: "aviso sai de `pedido`" },
    )
    .not.toBe("pedido");
  expect(aviso).toBeDefined();
  expect(aviso).toMatchObject({ situacao: "na_fila", origemDoTexto: "reserva", editado: true });
  await expect(page.getByText("Na fila").first()).toBeVisible();
});

test("aviso: texto com CPF é recusado com 422 e nada é gravado; leitura recebe 403", async ({
  browser,
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await escritorioComCliente(api, "aviso-recusas");
  const contato = await dados<{ id: string }>(
    await pedirEscrita(api, "POST", `/api/v1/clientes/${cliente.id}/contatos`, {
      nome: "Contato Teste Recusa",
      email: "contato.recusa@e2e.test",
    }),
  );
  const lote = await importarLote(api, [{ nome: "n.xml", xml: nfeDaRejeicao1091(cnpj, 74_001) }]);
  await esperarAnalise(api, lote, cliente.id, 1);
  const causas = (await (await api.get("/api/v1/causas")).json()) as { dados: { id: string }[] };
  const corpo = {
    clienteId: cliente.id,
    contatoId: contato.id,
    canal: "email",
    itens: [{ causaId: causas.dados[0]!.id }],
    assunto: "Ajuste nas notas",
    texto: "Corrija o CPF 123.456.789-09 na nota.",
    origemDoTexto: "reserva",
    editado: true,
  };
  const recusado = await postarAviso(api, corpo);
  expect(recusado.status()).toBe(422);
  const erro = (await recusado.json()) as { erro: { detalhes: { codigo: string }[] } };
  expect(erro.erro.detalhes.map((d) => d.codigo)).toContain("TEXTO_COM_DADO_PESSOAL");
  const lista = (await (await api.get("/api/v1/avisos")).json()) as { dados: unknown[] };
  expect(lista.dados).toHaveLength(0);

  const leitura = await pessoaDoEscritorio(browser, api, "leitura");
  try {
    const r = await postarAviso(leitura.request, { ...corpo, texto: "Texto sem dado pessoal." });
    expect(r.status()).toBe(403);
    expect((await leitura.request.get("/api/v1/avisos")).status()).toBe(403);
  } finally {
    await leitura.close();
  }
});
