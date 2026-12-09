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
import type { MotivoQuarentena } from "@/shared/contratos/v1-entrada";
import { GET } from "./route";
import { POST as descartar } from "./[id]/descartar/route";
import { POST as liberar } from "./[id]/liberar/route";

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

const CHAVE = "35261112345678000195550010000001231000001231";
function semear(motivo: MotivoQuarentena = "cnpj_fora_da_carteira", escritorioId = ESCRITORIO_A) {
  const id = crypto.randomUUID();
  const caminho = `${escritorioId}/lote/0001-a.xml`;
  entrada.armazenados.set(caminho, {
    tipo: "application/xml",
    bytes: new TextEncoder().encode("<nota/>"),
  });
  entrada.dados.quarentena.push({
    id,
    escritorioId,
    loteId: null,
    origem: "upload",
    motivo,
    nomeArquivo: "a.xml",
    chave: CHAVE,
    cnpjEmitente: "11222333000181",
    caminho,
    recebidoEm: "2026-11-24T10:00:00.000Z",
    resolvidoEm: null,
  });
  return { id, caminho };
}
const acao = (rota: typeof liberar, id: string, sufixo: string) =>
  rota(requisicao(`/api/v1/quarentena/${id}/${sufixo}`, { metodo: "POST" }), comParametros({ id }));

describe("GET /api/v1/quarentena", () => {
  it("lista os abertos do escritório, com a chave mascarada, e filtra por motivo", async () => {
    base.entrarComo("analista");
    semear("cnpj_fora_da_carteira");
    semear("nao_e_nota");
    semear("cnpj_fora_da_carteira", ESCRITORIO_B);
    const todas = await (await GET(requisicao("/api/v1/quarentena"), comParametros({}))).json();
    expect(todas.dados).toHaveLength(2);
    expect(JSON.stringify(todas)).not.toContain(CHAVE);
    expect(todas.dados[0].chaveMascarada).toBe("…001231");
    const filtradas = await (
      await GET(requisicao("/api/v1/quarentena?motivo=nao_e_nota"), comParametros({}))
    ).json();
    expect(filtradas.dados).toHaveLength(1);
  });
});

it("leitura não lista a quarentena (403)", async () => {
  base.entrarComo("leitura");
  expect((await GET(requisicao("/api/v1/quarentena"), comParametros({}))).status).toBe(403);
});

describe("liberar e descartar", () => {
  it("liberar copia o arquivo para um lote novo na fila e fecha o item", async () => {
    base.entrarComo("analista");
    const { id } = semear();
    const resposta = await acao(liberar, id, "liberar");
    expect(resposta.status).toBe(200);
    expect(entrada.dados.quarentena[0]!.resolvidoEm).not.toBeNull();
    expect(entrada.dados.filaDeLotes).toHaveLength(1);
    expect(entrada.dados.lotes[0]!.liberacaoDe).toBe(id);
    expect(entrada.armazenados.size).toBe(2);
  });

  it("liberar duas vezes: a segunda recusa (422) e não enfileira de novo", async () => {
    base.entrarComo("dono");
    const { id } = semear();
    await acao(liberar, id, "liberar");
    const segunda = await acao(liberar, id, "liberar");
    expect(segunda.status).toBe(422);
    expect(entrada.dados.filaDeLotes).toHaveLength(1);
  });

  it("motivo que não pode ser liberado só aceita descartar", async () => {
    base.entrarComo("analista");
    const { id } = semear("nao_e_nota");
    const resposta = await acao(liberar, id, "liberar");
    expect(resposta.status).toBe(422);
    expect(entrada.dados.filaDeLotes).toHaveLength(0);
  });

  it("descartar fecha o item e apaga o arquivo do Storage", async () => {
    base.entrarComo("analista");
    const { id, caminho } = semear();
    const resposta = await acao(descartar, id, "descartar");
    expect(resposta.status).toBe(204);
    expect(entrada.dados.quarentena[0]!.resolvidoEm).not.toBeNull();
    expect(entrada.armazenados.has(caminho)).toBe(false);
  });

  it("item de outro escritório responde 404 nas duas ações e nada muda", async () => {
    base.entrarComo("dono");
    const { id } = semear("cnpj_fora_da_carteira", ESCRITORIO_B);
    expect((await acao(liberar, id, "liberar")).status).toBe(404);
    expect((await acao(descartar, id, "descartar")).status).toBe(404);
    expect(entrada.dados.quarentena[0]!.resolvidoEm).toBeNull();
    expect(entrada.dados.filaDeLotes).toHaveLength(0);
  });

  it("leitura recebe 403 nas duas ações", async () => {
    base.entrarComo("leitura");
    const { id } = semear();
    expect((await acao(liberar, id, "liberar")).status).toBe(403);
    expect((await acao(descartar, id, "descartar")).status).toBe(403);
  });
});
