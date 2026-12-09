import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaExportacao } from "@/server/exportacao/dependencias";
import {
  criarFalsasDaExportacao,
  linhaDeExportacao,
  type FalsasDaExportacao,
} from "@/server/exportacao/testes/falsas";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { GET as baixar } from "./[id]/arquivo/route";
import { GET, POST } from "./route";

let base: Falsas;
let x: FalsasDaExportacao;
beforeEach(() => {
  base = criarFalsas();
  base.entrarComo("dono", ESCRITORIO_A);
  x = criarFalsasDaExportacao();
  usarDependencias(base);
  usarDependenciasDaExportacao(x);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaExportacao(null);
});

const nada = comParametros({});
const pedir = (corpo: unknown = {}) =>
  POST(requisicao("/api/v1/exportacoes", { metodo: "POST", corpo }), nada);
const arquivo = (id: string) =>
  baixar(requisicao(`/api/v1/exportacoes/${id}/arquivo`), comParametros({ id }));
const ID = "00000000-0000-4000-8000-000000000001";

describe("papéis", () => {
  it.each(["analista", "leitura"] as const)("%s recebe 403 em todas as rotas", async (papel) => {
    x.estado.exportacoes.push(
      linhaDeExportacao({ situacao: "pronta", expiraEm: "2099-01-01T00:00:00Z" }),
    );
    base.entrarComo(papel, ESCRITORIO_A);
    const respostas = [
      await GET(requisicao("/api/v1/exportacoes"), nada),
      await pedir(),
      await arquivo(ID),
    ];
    expect(respostas.map((r) => r.status)).toEqual([403, 403, 403]);
    expect(x.estado.pedidos).toBe(0);
  });

  it("sem sessão responde 401", async () => {
    base.entrarComo(null);
    expect((await GET(requisicao("/api/v1/exportacoes"), nada)).status).toBe(401);
  });
});

describe("pedir", () => {
  it("o dono recebe 202 com o pedido na fila", async () => {
    const resposta = await pedir();
    expect(resposta.status).toBe(202);
    expect((await resposta.json()).dados).toMatchObject({ situacao: "na_fila", venceEm: null });
  });

  it("pedir de novo com um em andamento devolve 200 com o mesmo, sem criar outro", async () => {
    const id = (await (await pedir()).json()).dados.id;
    const segunda = await pedir();
    expect(segunda.status).toBe(200);
    expect((await segunda.json()).dados.id).toBe(id);
    expect(x.estado.pedidos).toBe(1);
  });

  it("corpo com campo desconhecido é 400", async () => {
    expect((await pedir({ escritorioId: ESCRITORIO_B })).status).toBe(400);
  });

  it("limita a 3 pedidos por dia por escritório", async () => {
    const status: number[] = [];
    for (let i = 0; i < 4; i++) {
      x.estado.exportacoes = [];
      const resposta = await pedir();
      status.push(resposta.status);
      if (resposta.status === 429) expect(resposta.headers.get("retry-after")).not.toBeNull();
    }
    expect(status).toEqual([202, 202, 202, 429]);
  });

  it.each(["teste", "ativa", "atrasada", "suspensa", "cancelada"] as const)(
    "pede com a conta %s",
    async (situacao) => {
      base.plano.situacao = situacao;
      expect((await pedir()).status).toBe(202);
    },
  );
});

describe("listar", () => {
  it("devolve as últimas, com a situação, e uma pronta vencida já aparece como expirada", async () => {
    x.estado.exportacoes = [
      linhaDeExportacao({
        id: "00000000-0000-4000-8000-000000000003",
        situacao: "falhou",
        motivoFalha: "armazenamento",
      }),
      linhaDeExportacao({
        id: "00000000-0000-4000-8000-000000000002",
        situacao: "pronta",
        tamanhoBytes: 2048,
        prontaEm: "2026-11-01T10:00:00.000Z",
        expiraEm: "2026-11-08T10:00:00.000Z",
      }),
      linhaDeExportacao({
        id: "00000000-0000-4000-8000-000000000001",
        situacao: "pronta",
        prontaEm: "2099-01-01T00:00:00.000Z",
        expiraEm: "2099-01-08T00:00:00.000Z",
      }),
    ];
    const { dados } = await (await GET(requisicao("/api/v1/exportacoes"), nada)).json();
    expect(dados.map((d: { situacao: string }) => d.situacao)).toEqual([
      "falhou",
      "expirada",
      "pronta",
    ]);
    expect(dados[0].motivoFalha).toBe("armazenamento");
    expect(dados[1].venceEm).toBeNull();
    expect(dados[2].venceEm).toBe("2099-01-08T00:00:00.000Z");
  });

  it("parâmetro desconhecido na consulta é 400", async () => {
    expect((await GET(requisicao("/api/v1/exportacoes?escritorioId=x"), nada)).status).toBe(400);
  });
});

describe("baixar", () => {
  it("devolve a URL assinada de 5 minutos, depois de gravar a trilha, também com a conta cancelada", async () => {
    base.plano.situacao = "cancelada";
    x.estado.exportacoes.push(
      linhaDeExportacao({
        situacao: "pronta",
        prontaEm: "2026-12-03T15:05:00.000Z",
        expiraEm: "2099-01-01T00:00:00.000Z",
      }),
    );
    const resposta = await arquivo(ID);
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.url).toBe("https://storage.exemplo.test/assinada");
    expect(dados.nomeDoArquivo).toBe("exportacao-conforma-2026-12-03.zip");
    expect(new Date(dados.expiraEm).getTime() - base.agora().getTime()).toBe(300_000);
    expect(x.estado.ordem).toEqual(["trilha", "assinatura"]);
  });

  it.each(["na_fila", "gerando", "falhou", "expirada"] as const)(
    "%s não baixa: 422 SITUACAO_INVALIDA",
    async (situacao) => {
      x.estado.exportacoes.push(linhaDeExportacao({ situacao }));
      const resposta = await arquivo(ID);
      expect(resposta.status).toBe(422);
      expect((await resposta.json()).erro.detalhes[0].codigo).toBe("SITUACAO_INVALIDA");
      expect(x.estado.ordem).toEqual([]);
    },
  );

  it("pronta com o prazo vencido não baixa, mesmo antes de a rotina rodar", async () => {
    x.estado.exportacoes.push(
      linhaDeExportacao({
        situacao: "pronta",
        prontaEm: "2026-11-01T10:00:00.000Z",
        expiraEm: "2026-11-08T10:00:00.000Z",
      }),
    );
    expect((await arquivo(ID)).status).toBe(422);
  });

  it("exportação de outro escritório (invisível pela RLS) é 404 e id que não é UUID é 400", async () => {
    expect((await arquivo("00000000-0000-4000-8000-0000000000ff")).status).toBe(404);
    expect((await arquivo("x")).status).toBe(400);
  });

  it("limita o download a 30 por minuto por pessoa", async () => {
    x.estado.exportacoes.push(
      linhaDeExportacao({
        situacao: "pronta",
        prontaEm: "2026-12-03T15:05:00.000Z",
        expiraEm: "2099-01-01T00:00:00.000Z",
      }),
    );
    for (let i = 0; i < 30; i++) expect((await arquivo(ID)).status).toBe(200);
    expect((await arquivo(ID)).status).toBe(429);
  });
});
