import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaEntrada } from "@/server/entrada/dependencias";
import { criarFalsasDaEntrada, type FalsasDaEntrada } from "@/server/entrada/testes/falsas";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { GET, POST } from "./route";
import { GET as obter } from "./[id]/route";
import { POST as enviado } from "./[id]/enviado/route";

let base: Falsas;
let entrada: FalsasDaEntrada;
beforeEach(() => {
  base = criarFalsas();
  entrada = criarFalsasDaEntrada(base);
  usarDependencias(base);
  usarDependenciasDaEntrada(entrada);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaEntrada(null);
});

const nada = comParametros({});
const USUARIO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MB = 1024 * 1024;
const arquivos = (...itens: [string, string, number?][]) => ({
  arquivos: itens.map(([nome, tipo, tamanho]) => ({ nome, tipo, tamanho: tamanho ?? 1000 })),
});
const criar = (corpo: unknown) =>
  POST(requisicao("/api/v1/lotes", { metodo: "POST", corpo }), nada);

describe("POST /api/v1/lotes", () => {
  it("cria o lote aguardando envio e devolve uma URL de upload por arquivo, sem passar o ZIP pelo servidor", async () => {
    base.entrarComo("analista");
    const resposta = await criar(
      arquivos(["notas.zip", "application/zip", 90 * MB], ["a.xml", "text/xml"]),
    );
    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados.lote).toMatchObject({
      origem: "upload",
      situacao: "aguardando_envio",
      recebidos: 0,
    });
    expect(dados.envios).toHaveLength(2);
    expect(dados.envios[0].url).toContain(`${ESCRITORIO_A}/${dados.lote.id}/0001-notas.zip`);
    expect(dados.envios[1].url).toContain("/0002-a.xml");
    expect(dados.envios[0].expiraEm).toBe("2026-11-24T12:10:00.000Z");
    expect(dados.tamanhoMaximo).toBe(100 * MB);
    expect(entrada.armazenados.size).toBe(0);
  });

  it("dono também cria; leitura recebe 403 e não cria nada", async () => {
    base.entrarComo("dono");
    expect((await criar(arquivos(["a.xml", "text/xml"]))).status).toBe(201);
    base.entrarComo("leitura");
    expect((await criar(arquivos(["a.xml", "text/xml"]))).status).toBe(403);
    expect(entrada.dados.lotes).toHaveLength(1);
  });

  it("sem sessão responde 401", async () => {
    expect((await criar(arquivos(["a.xml", "text/xml"]))).status).toBe(401);
  });

  it("recusa tipo que não é xml nem zip, e nome que não combina com o tipo (400)", async () => {
    base.entrarComo("analista");
    expect((await criar(arquivos(["a.pdf", "text/xml"]))).status).toBe(400);
    expect((await criar(arquivos(["a.xml", "application/zip"]))).status).toBe(400);
    expect((await criar(arquivos(["a.zip", "text/xml"]))).status).toBe(400);
    expect(
      (await criar({ arquivos: [{ nome: "a.png", tipo: "image/png", tamanho: 10 }] })).status,
    ).toBe(400);
    expect(entrada.dados.lotes).toHaveLength(0);
  });

  it("recusa mais de 100 MB no total e mais de 500 arquivos", async () => {
    base.entrarComo("analista");
    const dois = arquivos(
      ["a.zip", "application/zip", 60 * MB],
      ["b.zip", "application/zip", 60 * MB],
    );
    expect((await criar(dois)).status).toBe(400);
    const muitos = Array.from(
      { length: 501 },
      (_, i) => [`${i}.xml`, "text/xml"] as [string, string],
    );
    expect((await criar(arquivos(...muitos))).status).toBe(400);
  });

  it("limita a criação de lotes por escritório (429)", async () => {
    base.entrarComo("analista");
    base.contadores.set(`lote:${ESCRITORIO_A}`, 30);
    expect((await criar(arquivos(["a.xml", "text/xml"]))).status).toBe(429);
  });
});

describe("GET /api/v1/lotes e /lotes/[id]", () => {
  it("lista só os lotes do escritório da sessão, com paginação", async () => {
    base.entrarComo("leitura");
    await entrada.entrada.abrirLote(ESCRITORIO_A, USUARIO);
    await entrada.entrada.abrirLote(ESCRITORIO_B, USUARIO);
    const resposta = await GET(requisicao("/api/v1/lotes"), nada);
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    expect(corpo.dados).toHaveLength(1);
    expect(corpo.paginacao.total).toBe(1);
  });

  it("outro escritório não vê o lote: 404, igual a um lote que não existe", async () => {
    base.entrarComo("dono");
    const doOutro = await entrada.entrada.abrirLote(ESCRITORIO_B, USUARIO);
    const resposta = await obter(
      requisicao(`/api/v1/lotes/${doOutro.id}`),
      comParametros({ id: doOutro.id }),
    );
    expect(resposta.status).toBe(404);
  });

  it("mostra a quarentena do lote por motivo", async () => {
    base.entrarComo("analista");
    const lote = await entrada.entrada.abrirLote(ESCRITORIO_A, USUARIO);
    for (const motivo of ["nao_e_nota", "nao_e_nota", "cnpj_fora_da_carteira"] as const) {
      entrada.dados.quarentena.push({
        id: crypto.randomUUID(),
        escritorioId: ESCRITORIO_A,
        loteId: lote.id,
        origem: "upload",
        motivo,
        nomeArquivo: "a.xml",
        chave: null,
        cnpjEmitente: null,
        caminho: "x",
        recebidoEm: "2026-11-24T10:00:00.000Z",
        resolvidoEm: null,
      });
    }
    const resposta = await obter(
      requisicao(`/api/v1/lotes/${lote.id}`),
      comParametros({ id: lote.id }),
    );
    expect((await resposta.json()).dados.quarentenaPorMotivo).toEqual({
      nao_e_nota: 2,
      cnpj_fora_da_carteira: 1,
    });
  });
});

describe("POST /api/v1/lotes/[id]/enviado", () => {
  const marcar = (id: string) =>
    enviado(requisicao(`/api/v1/lotes/${id}/enviado`, { metodo: "POST" }), comParametros({ id }));

  it("tira o lote de aguardando_envio e põe uma mensagem na fila lotes, com o id da requisição", async () => {
    base.entrarComo("analista");
    const lote = await entrada.entrada.abrirLote(ESCRITORIO_A, USUARIO);
    const resposta = await marcar(lote.id);
    expect(resposta.status).toBe(202);
    expect((await resposta.json()).dados.situacao).toBe("na_fila");
    expect(entrada.dados.filaDeLotes).toHaveLength(1);
    expect(entrada.dados.filaDeLotes[0]!.loteId).toBe(lote.id);
    expect(entrada.dados.filaDeLotes[0]!.idRequisicao).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("chamar de novo não enfileira outra vez", async () => {
    base.entrarComo("analista");
    const lote = await entrada.entrada.abrirLote(ESCRITORIO_A, USUARIO);
    await marcar(lote.id);
    expect((await marcar(lote.id)).status).toBe(202);
    expect(entrada.dados.filaDeLotes).toHaveLength(1);
  });

  it("lote de outro escritório responde 404 e leitura responde 403", async () => {
    base.entrarComo("analista");
    const doOutro = await entrada.entrada.abrirLote(ESCRITORIO_B, USUARIO);
    expect((await marcar(doOutro.id)).status).toBe(404);
    expect(entrada.dados.filaDeLotes).toHaveLength(0);
    base.entrarComo("leitura");
    expect((await marcar(doOutro.id)).status).toBe(403);
  });
});
