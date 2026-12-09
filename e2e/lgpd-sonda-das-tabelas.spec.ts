import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dados, ORIGEM, pedirEscrita } from "./apoio/api.ts";
import {
  SONDA,
  comSonda,
  escritorioComCliente,
  esperarAnalise,
  importarLote,
  nfeDeProducao,
} from "./apoio/onda-3.ts";
import { expect, test } from "./apoio/teste.ts";

/** Lê o banco local pelo contêiner, só com SELECT. */
function consultar(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", "supabase_db_conforma", "psql", "-U", "postgres", "-At", "-c", sql],
    { encoding: "utf8" },
  ).trim();
}

/** Tabelas criadas pelas migrações da onda 3 (004, 005, 006 e 007), em `public` ou `privado`. */
function tabelasDaOnda3(): string[] {
  const pasta = "supabase/migrations";
  const nomes = new Set<string>();
  for (const arquivo of readdirSync(pasta).filter((a) => /^202611(27|28)/.test(a))) {
    const sql = readFileSync(`${pasta}/${arquivo}`, "utf8");
    for (const m of sql.matchAll(
      /create table (?:if not exists )?((?:public|privado)\.[a-z_0-9]+)/gi,
    ))
      nomes.add(m[1]!.toLowerCase());
  }
  return [...nomes].sort();
}

const PADROES = [
  SONDA.cpf,
  SONDA.cpfMascarado,
  SONDA.nome,
  SONDA.descricao,
  SONDA.razaoSocialDeMei,
];

function ondeAparece(tabela: string): string[] {
  // `t::text` serializa a linha inteira (todas as colunas, inclusive jsonb), então cobre cada coluna de texto.
  return PADROES.filter(
    (p) => Number(consultar(`select count(*) from ${tabela} t where t::text ilike '%${p}%'`)) > 0,
  ).map((p) => `${tabela}: ${p.length} caracteres`);
}

test("a sonda de LGPD (CPF, nome, descrição e razão social fictícios) não aparece em evento_auditoria nem nas tabelas novas da onda 3", async ({
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await escritorioComCliente(api, "sonda-tabelas");
  const xmls = [
    ...Array.from({ length: 6 }, (_, i) =>
      nfeDeProducao(cnpj, 91_001 + i, "nota-18301-cbs-errada.xml"),
    ),
    nfeDeProducao(cnpj, 91_020, "nota-18307-um-centavo.xml"),
    nfeDeProducao(cnpj, 91_030, "nota-18300-correta.xml"),
  ].map(comSonda);
  const lote = await importarLote(
    api,
    xmls.map((xml, i) => ({ nome: `n-${i}.xml`, xml })),
  );
  const notas = await esperarAnalise(api, lote, cliente.id, xmls.length);

  // O cliente com razão social de pessoa e CPF no fim: o nome não pode vazar para as tabelas novas.
  const trocou = await pedirEscrita(api, "PATCH", `/api/v1/clientes/${cliente.id}`, {
    razaoSocial: `${SONDA.razaoSocialDeMei} ${SONDA.cpf}`,
  });
  expect(trocou.status(), await trocou.text()).toBe(200);

  // Fluxos da onda 3: detalhe da nota, baixar causa, ignorar, reabrir, reanalisar e avisar.
  for (const n of notas) await api.get(`/api/v1/notas/${n.id}/analise`);
  await api.get(`/api/v1/notas/${notas[0]!.id}/dados`);
  const causas = (await (await api.get("/api/v1/causas")).json()) as {
    dados: { id: string; codigo: string }[];
  };
  const [primeira, segunda] = causas.dados;
  await pedirEscrita(api, "POST", `/api/v1/causas/${primeira!.id}/corrigir`, {});
  await pedirEscrita(api, "POST", `/api/v1/causas/${primeira!.id}/reabrir`, {});
  await pedirEscrita(api, "POST", `/api/v1/causas/${segunda!.id}/ignorar`, { motivo: "outro" });
  await pedirEscrita(api, "POST", "/api/v1/analise/reanalisar", {
    tipo: "cliente",
    clienteId: cliente.id,
  });
  const contato = await dados<{ id: string }>(
    await pedirEscrita(api, "POST", `/api/v1/clientes/${cliente.id}/contatos`, {
      nome: "Contato Teste Sonda",
      email: "contato.sonda@e2e.test",
    }),
  );
  const aviso = await api.fetch("/api/v1/avisos", {
    method: "POST",
    headers: { origin: ORIGEM, "idempotency-key": randomUUID() },
    data: {
      clienteId: cliente.id,
      contatoId: contato.id,
      canal: "email",
      itens: [{ causaId: primeira!.id }],
      assunto: "Ajuste nas notas",
      texto: "Olá, há um ajuste a fazer nas notas do mês. Fico à disposição.",
      origemDoTexto: "reserva",
      editado: false,
    },
  });
  expect(aviso.status(), await aviso.text()).toBe(202);
  // Dá tempo ao worker de ligar o aviso à mensagem e de reanalisar.
  await expect
    .poll(async () => {
      const r = await api.get("/api/v1/avisos", { params: { clienteId: cliente.id } });
      return ((await r.json()) as { dados: { situacao: string }[] }).dados[0]?.situacao;
    })
    .not.toBe("pedido");
  await esperarAnalise(api, lote, cliente.id, xmls.length);

  // 1. evento_auditoria nunca guarda os dados da sonda.
  const auditoria = ondeAparece("public.evento_auditoria");
  expect(auditoria).toEqual([]);

  // 2. nenhuma tabela nova da onda 3 guarda a sonda.
  const tabelas = tabelasDaOnda3();
  expect(tabelas.length).toBeGreaterThan(5);
  const vazamentos = tabelas.flatMap(ondeAparece);
  expect(vazamentos, `tabelas novas com dado da sonda (${tabelas.length} conferidas)`).toEqual([]);
});
