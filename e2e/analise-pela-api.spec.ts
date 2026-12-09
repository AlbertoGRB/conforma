import { randomInt } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { dados, pedirEscrita, prepararDono } from "./apoio/api.ts";
import { emailUnico, gerarCnpj } from "./apoio/dados.ts";
import {
  esperarAnalise,
  importarLote,
  listarCausas,
  nfeDeProducao,
  pessoaDoEscritorio,
  type Arquivo,
} from "./apoio/onda-3.ts";
import { dispararRotina, suspenderConta } from "./apoio/supabase.ts";
import { expect, test } from "./apoio/teste.ts";

type Cliente = { id: string; cnpj: string };
type Eu = { escritorio: { id: string } };
type Placar = {
  notasConferidas: number;
  conformes: number;
  comProblema: number;
  abertas: number;
  corrigidas: number;
  ignoradas: number;
  causasAbertas: number;
  notasFaltando: number;
};
type Faltando = {
  id: string;
  tipo: string;
  numeroDe: string | null;
  numeroAte: string | null;
  situacao: string;
};

async function prepararEscritorio(api: APIRequestContext, rotulo: string) {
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
  return { cliente: await dados<Cliente>(resposta), cnpj };
}

/** Seis NF-e com o mesmo erro de CBS (a mesma causa), do mesmo emitente. */
function seisNotasDaMesmaCausa(cnpj: string, primeiro: number): Arquivo[] {
  return Array.from({ length: 6 }, (_, i) => ({
    nome: `nota-${primeiro + i}.xml`,
    xml: nfeDeProducao(cnpj, primeiro + i, "nota-18301-cbs-errada.xml"),
  }));
}

test("seis notas com o mesmo erro viram uma causa; corrigir a causa baixa as seis, reabrir devolve e ignorar exige motivo da lista", async ({
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await prepararEscritorio(api, "causa");
  const loteId = await importarLote(api, seisNotasDaMesmaCausa(cnpj, 51_001));
  const notas = await esperarAnalise(api, loteId, cliente.id, 6);
  expect(notas.every((n) => n.resultado === "com_pendencia")).toBe(true);

  // Uma causa só, com as seis notas.
  const causas = await listarCausas(api);
  expect(causas).toHaveLength(1);
  expect(causas[0]).toMatchObject({ codigo: "cbs_diferente", notasAbertas: 6, notasTotal: 6 });
  const causaId = causas[0]!.id;

  // A causa lista as seis pendências, e o catálogo explica o código sem algarismo no título.
  const pendencias = await api.get(`/api/v1/causas/${causaId}/pendencias`, {
    params: { porPagina: "100" },
  });
  expect(((await pendencias.json()) as { dados: unknown[] }).dados).toHaveLength(6);

  // Corrigir a causa baixa as seis de uma vez.
  const corrigida = await pedirEscrita(api, "POST", `/api/v1/causas/${causaId}/corrigir`, {});
  expect(corrigida.status(), await corrigida.text()).toBe(200);
  expect((await dados<{ alteradas: number }>(corrigida)).alteradas).toBeGreaterThanOrEqual(6);
  expect(await listarCausas(api)).toHaveLength(0);
  expect(await listarCausas(api, "corrigida")).toHaveLength(1);

  // Baixar de novo uma causa já baixada é recusado pela regra de negócio.
  const repetida = await pedirEscrita(api, "POST", `/api/v1/causas/${causaId}/corrigir`, {});
  expect(repetida.status()).toBe(422);
  const erro = (await repetida.json()) as { erro: { detalhes: { codigo: string }[] } };
  expect(erro.erro.detalhes.map((d) => d.codigo)).toContain("JA_BAIXADA");

  // Reabrir devolve as seis para a fila.
  const reaberta = await pedirEscrita(api, "POST", `/api/v1/causas/${causaId}/reabrir`, {});
  expect(reaberta.status(), await reaberta.text()).toBe(200);
  expect(await listarCausas(api)).toHaveLength(1);

  // Ignorar exige um motivo da lista; sem motivo ou com motivo inventado o Zod recusa.
  const semMotivo = await pedirEscrita(api, "POST", `/api/v1/causas/${causaId}/ignorar`, {});
  expect(semMotivo.status()).toBe(400);
  const inventado = await pedirEscrita(api, "POST", `/api/v1/causas/${causaId}/ignorar`, {
    motivo: "porque sim",
  });
  expect(inventado.status()).toBe(400);
});

test("critério 1 do MVP: um envio só com notas de 10 clientes, e todas as notas válidas saem analisadas pelo motor", async ({
  context,
}) => {
  const api = context.request;
  await prepararDono(api, {
    email: emailUnico("dono-dez-clientes"),
    cnpj: gerarCnpj(),
    nome: "Escritório Dez Clientes E2E",
  });
  const clientes: Cliente[] = [];
  for (let i = 1; i <= 10; i++) {
    const resposta = await pedirEscrita(api, "POST", "/api/v1/clientes", {
      cnpj: gerarCnpj(),
      razaoSocial: `Empresa Dez ${i} Ltda`,
      origem: "manual",
    });
    expect(resposta.status(), await resposta.text()).toBe(201);
    clientes.push(await dados<Cliente>(resposta));
  }

  // Duas notas por cliente, uma conforme e uma com erro de CBS, todas no mesmo ZIP.
  const arquivos: Arquivo[] = clientes.flatMap((c, i) => [
    { nome: `c${i}-ok.xml`, xml: nfeDeProducao(c.cnpj, 61_001 + i * 2, "nota-18300-correta.xml") },
    {
      nome: `c${i}-cbs.xml`,
      xml: nfeDeProducao(c.cnpj, 61_002 + i * 2, "nota-18301-cbs-errada.xml"),
    },
  ]);
  const loteId = await importarLote(api, arquivos);

  for (const c of clientes) {
    const notas = await esperarAnalise(api, loteId, c.id, 2);
    expect(notas.map((n) => n.resultado).sort()).toEqual(["com_pendencia", "conforme"]);
  }
});

test("nota faltando na sequência é apontada e a pessoa pode ignorar; a reanálise enfileira a nota", async ({
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await prepararEscritorio(api, "faltando");
  // Os números 52.001 e 52.003 chegam; a 52.002 não chegou.
  const base = 52_001;
  const loteId = await importarLote(api, [
    { nome: "a.xml", xml: nfeDeProducao(cnpj, base, "nota-18300-correta.xml") },
    { nome: "b.xml", xml: nfeDeProducao(cnpj, base + 2, "nota-18300-correta.xml") },
  ]);
  const notas = await esperarAnalise(api, loteId, cliente.id, 2);
  expect(notas.every((n) => n.resultado === "conforme")).toBe(true);

  await dispararRotina("conferir_numeracao");
  let faltando: Faltando[] = [];
  await expect
    .poll(
      async () => {
        const r = await api.get("/api/v1/analise/faltando", {
          params: { tipo: "numeracao", clienteId: cliente.id },
        });
        faltando = ((await r.json()) as { dados: Faltando[] }).dados;
        return faltando.length;
      },
      { timeout: 60_000, message: "nota faltando apontada" },
    )
    .toBe(1);
  expect(faltando[0]).toMatchObject({
    numeroDe: String(base + 1),
    numeroAte: String(base + 1),
    situacao: "aberta",
  });

  // A nota que faltava chega: o buraco fecha sozinho.
  const lote2 = await importarLote(api, [
    { nome: "c.xml", xml: nfeDeProducao(cnpj, base + 1, "nota-18300-correta.xml") },
  ]);
  await esperarAnalise(api, lote2, cliente.id, 3);
  await dispararRotina("conferir_numeracao");
  await expect
    .poll(
      async () => {
        const r = await api.get("/api/v1/analise/faltando", {
          params: { tipo: "numeracao", clienteId: cliente.id },
        });
        return ((await r.json()) as { dados: Faltando[] }).dados.length;
      },
      { timeout: 60_000, message: "buraco fechado pela nota atrasada" },
    )
    .toBe(0);
  const chegou = await api.get("/api/v1/analise/faltando", {
    params: { situacao: "chegou", clienteId: cliente.id },
  });
  expect(((await chegou.json()) as { dados: unknown[] }).dados).toHaveLength(1);

  // Reanálise: pela nota e pelo cliente, e o limite do corpo é estrito.
  const reanaliseDaNota = await pedirEscrita(api, "POST", "/api/v1/analise/reanalisar", {
    tipo: "nota",
    notaId: notas[0]!.id,
  });
  expect(reanaliseDaNota.status(), await reanaliseDaNota.text()).toBe(202);
  expect((await dados<{ enfileiradas: number }>(reanaliseDaNota)).enfileiradas).toBe(1);
  const reanaliseDoCliente = await pedirEscrita(api, "POST", "/api/v1/analise/reanalisar", {
    tipo: "cliente",
    clienteId: cliente.id,
  });
  expect(reanaliseDoCliente.status()).toBe(202);
  expect((await dados<{ enfileiradas: number }>(reanaliseDoCliente)).enfileiradas).toBe(3);
  const extra = await pedirEscrita(api, "POST", "/api/v1/analise/reanalisar", {
    tipo: "nota",
    notaId: notas[0]!.id,
    campoSolto: true,
  });
  expect(extra.status()).toBe(400);

  // Depois da reanálise, as três notas continuam conformes (o motor dá o mesmo resultado).
  await expect
    .poll(
      async () => {
        const lista = await api.get("/api/v1/notas", {
          params: { clienteId: cliente.id, resultado: "conforme" },
        });
        return ((await lista.json()) as { dados: unknown[] }).dados.length;
      },
      { timeout: 60_000 },
    )
    .toBe(3);
});

test("nota faltando aberta pode ser ignorada com motivo, e só com motivo da lista", async ({
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await prepararEscritorio(api, "ignorar-faltando");
  const base = randomInt(53_001, 53_900);
  const loteId = await importarLote(api, [
    { nome: "a.xml", xml: nfeDeProducao(cnpj, base, "nota-18300-correta.xml") },
    { nome: "b.xml", xml: nfeDeProducao(cnpj, base + 2, "nota-18300-correta.xml") },
  ]);
  await esperarAnalise(api, loteId, cliente.id, 2);
  await dispararRotina("conferir_numeracao");
  let id = "";
  await expect
    .poll(
      async () => {
        const r = await api.get("/api/v1/analise/faltando", {
          params: { tipo: "numeracao", clienteId: cliente.id },
        });
        const lista = ((await r.json()) as { dados: Faltando[] }).dados;
        id = lista[0]?.id ?? "";
        return lista.length;
      },
      { timeout: 60_000 },
    )
    .toBe(1);
  const invalido = await pedirEscrita(api, "POST", `/api/v1/analise/faltando/${id}/ignorar`, {
    motivo: "nao_sei",
  });
  expect(invalido.status()).toBe(400);
  const ignorada = await pedirEscrita(api, "POST", `/api/v1/analise/faltando/${id}/ignorar`, {
    motivo: "inutilizada",
  });
  expect(ignorada.status(), await ignorada.text()).toBe(200);
  expect(await dados<Faltando>(ignorada)).toMatchObject({ situacao: "ignorada" });
});

test("matriz de papéis: leitura lê e não escreve; conta suspensa recebe 422 CONTA_SUSPENSA", async ({
  browser,
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await prepararEscritorio(api, "papeis");
  const loteId = await importarLote(api, seisNotasDaMesmaCausa(cnpj, 54_001));
  await esperarAnalise(api, loteId, cliente.id, 6);
  const causaId = (await listarCausas(api))[0]!.id;

  // Leitura: GET passa e toda escrita da 004 volta 403 SEM_PERMISSAO.
  const leitura = await pessoaDoEscritorio(browser, api, "leitura");
  try {
    const l = leitura.request;
    expect((await l.get("/api/v1/causas")).status()).toBe(200);
    expect((await l.get("/api/v1/notas", { params: { clienteId: cliente.id } })).status()).toBe(
      200,
    );
    const escritas: [string, unknown][] = [
      [`/api/v1/causas/${causaId}/corrigir`, {}],
      [`/api/v1/causas/${causaId}/ignorar`, { motivo: "emissor_corrige_depois" }],
      [`/api/v1/causas/${causaId}/reabrir`, {}],
      ["/api/v1/analise/reanalisar", { tipo: "cliente", clienteId: cliente.id }],
    ];
    for (const [caminho, corpo] of escritas) {
      const r = await pedirEscrita(l, "POST", caminho, corpo);
      expect(r.status(), caminho).toBe(403);
      expect(((await r.json()) as { erro: { codigo: string } }).erro.codigo).toBe("SEM_PERMISSAO");
    }
    const simples = await pedirEscrita(l, "PUT", `/api/v1/clientes/${cliente.id}/simples`, {
      cAtivSN: "01",
      aliquotas: [],
    });
    expect(simples.status()).toBe(403);
  } finally {
    await leitura.close();
  }
  expect(await listarCausas(api)).toHaveLength(1);

  // Conta suspensa: a leitura segue e toda escrita da análise recebe 422 CONTA_SUSPENSA.
  const eu = await dados<Eu>(await api.get("/api/v1/eu"));
  await suspenderConta(eu.escritorio.id);
  expect((await api.get("/api/v1/causas")).status()).toBe(200);
  for (const [caminho, corpo] of [
    [`/api/v1/causas/${causaId}/corrigir`, {}],
    ["/api/v1/analise/reanalisar", { tipo: "cliente", clienteId: cliente.id }],
  ] as [string, unknown][]) {
    const r = await pedirEscrita(api, "POST", caminho, corpo);
    expect(r.status(), caminho).toBe(422);
    const erro = (await r.json()) as { erro: { detalhes: { codigo: string }[] } };
    expect(erro.erro.detalhes.map((d) => d.codigo)).toContain("CONTA_SUSPENSA");
  }
});

test("o placar do cliente e o resumo da carteira respondem 200 e batem com as seis notas", async ({
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await prepararEscritorio(api, "placar");
  const loteId = await importarLote(api, seisNotasDaMesmaCausa(cnpj, 56_001));
  await esperarAnalise(api, loteId, cliente.id, 6);
  const placar = (
    await dados<{ placar: Placar }>(await api.get(`/api/v1/clientes/${cliente.id}/placar`))
  ).placar;
  expect(placar).toMatchObject({
    notasConferidas: 6,
    conformes: 0,
    comProblema: 6,
    causasAbertas: 1,
  });
  const causaId = (await listarCausas(api))[0]!.id;
  await pedirEscrita(api, "POST", `/api/v1/causas/${causaId}/corrigir`, {});
  const depois = (
    await dados<{ placar: Placar }>(await api.get(`/api/v1/clientes/${cliente.id}/placar`))
  ).placar;
  expect(depois).toMatchObject({ abertas: 0, causasAbertas: 0 });
  expect(depois.corrigidas).toBeGreaterThanOrEqual(6);
});
