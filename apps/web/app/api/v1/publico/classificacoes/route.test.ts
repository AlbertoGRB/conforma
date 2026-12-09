import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import {
  usarBuscadorDeClassificacoes,
  type BuscadorDeClassificacoes,
} from "@/server/ferramentas/servico";
import { comParametros, criarFalsas, requisicao, type Falsas } from "@/server/testes/falsas";
import type { RespostaDaBusca } from "@/shared/contratos/v1-ferramentas";
import { GET } from "./route";

const RESPOSTA: RespostaDaBusca = {
  versao: {
    versaoApp: "1.7.2",
    versaoDb: "V0073",
    dataVersaoDb: "2026-11-09",
    dataReferencia: "2026-12-03",
    copiadaEm: "2026-12-03T07:00:00.000Z",
  },
  classificacoes: [
    {
      codigo: "000001",
      cst: "000",
      cstDescricao: "Tributação integral",
      descricao: "Situações tributadas integralmente pelo IBS e CBS.",
      tipoAliquota: "Padrão",
      nomenclatura: "NBS ou NCM",
      tratamento: "Tributação integral",
      reducaoCbs: 0,
      reducaoIbsUf: 0,
      reducaoIbsMun: 0,
      documentos: ["NF-e", "NFS-e"],
      atualizadaEm: "2026-10-01",
      fundamentacao: [{ texto: "Regra Geral", textoCurto: "LC 214/2025", referencia: "Livro I" }],
      todasNbs: true,
    },
  ],
  ncms: [],
  nbs: [],
  cortou: false,
};

let falsas: Falsas;
let buscador: ReturnType<typeof vi.fn<BuscadorDeClassificacoes>>;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
  buscador = vi.fn<BuscadorDeClassificacoes>(async () => RESPOSTA);
  usarBuscadorDeClassificacoes(buscador);
});
afterEach(() => {
  usarDependencias(null);
  usarBuscadorDeClassificacoes(null);
});

const buscar = (busca: string | null, ip = "203.0.113.7") =>
  GET(
    requisicao(
      `/api/v1/publico/classificacoes${busca === null ? "" : `?busca=${encodeURIComponent(busca)}`}`,
      { cabecalhos: { "x-real-ip": ip } },
    ),
    comParametros({}),
  );

describe("GET /api/v1/publico/classificacoes", () => {
  it("responde sem sessão, no envelope, com a versão do motor", async () => {
    expect(falsas.estado.usuario).toBeNull();
    const r = await buscar("000001");
    expect(r.status).toBe(200);
    expect((await r.json()).dados).toEqual(RESPOSTA);
  });

  it("interpreta a busca: código vira dígitos, palavra vira lista normalizada", async () => {
    await buscar("2203.00.00");
    expect(buscador).toHaveBeenLastCalledWith({ tipo: "numero", digitos: "22030000" });
    await buscar("Transporte Público");
    expect(buscador).toHaveBeenLastCalledWith({
      tipo: "texto",
      palavras: ["transporte", "publico"],
    });
  });

  it("recusa busca com menos de 2 caracteres (400) sem consultar o banco", async () => {
    for (const curta of ["a", " 7 ", "0.", "  "]) {
      const r = await buscar(curta);
      expect(r.status).toBe(400);
      expect((await r.json()).erro.detalhes).toEqual([
        { campo: "busca", codigo: expect.any(String) },
      ]);
    }
    expect(buscador).not.toHaveBeenCalled();
  });

  it("recusa sem o parâmetro, com parâmetro a mais e busca grande demais", async () => {
    expect((await buscar(null)).status).toBe(400);
    const extra = await GET(
      requisicao("/api/v1/publico/classificacoes?busca=abc&outro=1"),
      comParametros({}),
    );
    expect(extra.status).toBe(400);
    expect((await buscar("a".repeat(81))).status).toBe(400);
    expect(buscador).not.toHaveBeenCalled();
  });

  it("busca fora dos limites do banco vira erro de validação (400), não 500", async () => {
    for (const fora of [
      "1".repeat(21),
      "a1 b2 c3 d4 e5 f6 g7 h8 i9 j0 k1",
      `servico ${"x".repeat(41)}`,
    ]) {
      const r = await buscar(fora);
      expect(r.status).toBe(400);
      expect((await r.json()).erro.detalhes).toEqual([
        { campo: "busca", codigo: expect.any(String) },
      ]);
    }
    expect(buscador).not.toHaveBeenCalled();
  });

  it("limita a 30 buscas por minuto por IP (429 com Retry-After)", async () => {
    for (let i = 0; i < 30; i++) expect((await buscar("000001", "198.51.100.9")).status).toBe(200);
    const trinta_e_uma = await buscar("000001", "198.51.100.9");
    expect(trinta_e_uma.status).toBe(429);
    expect(trinta_e_uma.headers.get("retry-after")).not.toBeNull();
    expect((await buscar("000001", "198.51.100.10")).status).toBe(200);
  });

  it("o limite vale antes de qualquer consulta: busca recusada também gasta a cota", async () => {
    for (let i = 0; i < 30; i++) await buscar("a", "198.51.100.11");
    expect((await buscar("000001", "198.51.100.11")).status).toBe(429);
  });

  it("não guarda a busca em lugar nenhum: o log não leva o texto digitado", async () => {
    await buscar("planos de saude do fulano");
    expect(falsas.linhasDeLog.join("\n")).not.toContain("fulano");
  });

  it("não aceita escrita: só existe GET", async () => {
    const modulo = await import("./route");
    expect(Object.keys(modulo)).toEqual(["GET"]);
  });

  it("falha do banco vira erro interno, sem vazar o motivo", async () => {
    buscador.mockRejectedValueOnce(new Error("conexão com 10.0.0.5 recusada"));
    const r = await buscar("000001");
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("10.0.0.5");
  });
});
