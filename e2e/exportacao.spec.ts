import { createRequire } from "node:module";
import { request, type APIRequestContext } from "@playwright/test";
import {
  ARQUIVOS_DA_EXPORTACAO,
  CABECALHO_DE_NOTAS,
} from "../packages/dominio/src/exportacao/index.ts";
import { dados, pedirEscrita } from "./apoio/api.ts";
import {
  SONDA,
  comSonda,
  escritorioComCliente,
  esperarAnalise,
  importarLote,
  nfeDeProducao,
  pessoaDoEscritorio,
} from "./apoio/onda-3.ts";
import { expect, test } from "./apoio/teste.ts";

type Exportacao = { id: string; situacao: string; tamanhoBytes: number | null };

/** O yauzl é dependência do worker; daqui ele se resolve pelo package.json de lá. */
type Zip = {
  readEntry(): void;
  on(evento: string, ouvinte: (...argumentos: never[]) => void): void;
  openReadStream(
    entrada: { fileName: string },
    retorno: (erro: Error | null, leitura: NodeJS.ReadableStream) => void,
  ): void;
  close(): void;
};
const yauzl = createRequire(new URL("../apps/worker/package.json", import.meta.url))("yauzl") as {
  fromBuffer(
    bytes: Buffer,
    opcoes: { lazyEntries: boolean },
    retorno: (erro: Error | null, zip: Zip) => void,
  ): void;
};

function lerZip(bytes: Buffer): Promise<Map<string, string>> {
  return new Promise((resolver, rejeitar) => {
    yauzl.fromBuffer(bytes, { lazyEntries: true }, (erro, zip) => {
      if (erro) return rejeitar(erro);
      const arquivos = new Map<string, string>();
      zip.on("entry", ((entrada: { fileName: string }) => {
        zip.openReadStream(entrada, (falha, leitura) => {
          if (falha) return rejeitar(falha);
          const partes: Buffer[] = [];
          leitura.on("data", (parte: Buffer) => partes.push(parte));
          leitura.on("end", () => {
            arquivos.set(entrada.fileName, Buffer.concat(partes).toString("utf8"));
            zip.readEntry();
          });
        });
      }) as never);
      zip.on("end", (() => resolver(arquivos)) as never);
      zip.readEntry();
    });
  });
}

async function baixarZip(api: APIRequestContext, id: string): Promise<Buffer> {
  const r = await api.get(`/api/v1/exportacoes/${id}/arquivo`);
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

test("o dono pede a exportação, espera ficar pronta, baixa o ZIP e confere os 5 arquivos sem a sonda de LGPD", async ({
  page,
  context,
}) => {
  const api = context.request;
  const { cliente, cnpj } = await escritorioComCliente(api, "exportacao");
  const xmls = [nfeDeProducao(cnpj, 91_001, "nota-18301-cbs-errada.xml")].map(comSonda);
  const lote = await importarLote(
    api,
    xmls.map((xml, i) => ({ nome: `n-${i}.xml`, xml })),
  );
  await esperarAnalise(api, lote, cliente.id, xmls.length);

  // Pela tela: a seção existe, sem exportação ainda.
  await page.goto("/configuracoes/escritorio");
  await expect(
    page.getByRole("heading", { name: "Exportar dados do escritório", level: 2 }),
  ).toBeVisible();

  const pedido = await pedirEscrita(api, "POST", "/api/v1/exportacoes", {});
  expect(pedido.status(), await pedido.text()).toBe(202);
  const { id } = await dados<Exportacao>(pedido);

  await expect
    .poll(
      async () =>
        (await dados<Exportacao[]>(await api.get("/api/v1/exportacoes"))).find((e) => e.id === id)
          ?.situacao,
      { timeout: 90_000, message: "exportação pronta" },
    )
    .toBe("pronta");

  const arquivos = await lerZip(await baixarZip(api, id));
  expect([...arquivos.keys()].sort()).toEqual(ARQUIVOS_DA_EXPORTACAO.map((a) => a.nome).sort());
  expect(arquivos.get("notas.csv")!.split("\r\n")[0]).toContain(CABECALHO_DE_NOTAS.join(";"));
  expect(arquivos.get("clientes.csv")).toContain(cliente.razaoSocial);

  const tudo = [...arquivos.values()].join("\n");
  for (const segredo of [SONDA.cpf, SONDA.cpfMascarado, SONDA.nome, SONDA.descricao]) {
    expect(tudo, "dado da sonda na exportação").not.toContain(segredo);
  }

  // Pela tela: a exportação pronta aparece com o botão de baixar.
  await page.reload();
  await expect(page.getByRole("button", { name: "Baixar" }).first()).toBeVisible();
});

test("o analista não vê a seção e a API responde 403", async ({ browser, context }) => {
  const api = context.request;
  await escritorioComCliente(api, "exportacao-papel");
  const analista = await pessoaDoEscritorio(browser, api, "analista");
  try {
    const pagina = await analista.newPage();
    await pagina.goto("/configuracoes/escritorio");
    await expect(pagina.getByLabel("Razão social")).toBeVisible();
    await expect(pagina.getByRole("heading", { name: "Exportar dados do escritório" })).toHaveCount(
      0,
    );
    const lista = await analista.request.get("/api/v1/exportacoes");
    expect(lista.status()).toBe(403);
    const pedido = await pedirEscrita(analista.request, "POST", "/api/v1/exportacoes", {});
    expect(pedido.status()).toBe(403);
  } finally {
    await analista.close();
  }
});
