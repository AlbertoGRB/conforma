import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaEntrada } from "@/server/entrada/dependencias";
import {
  criarFalsasDaEntrada,
  DOMINIO_DO_EMAIL,
  type FalsasDaEntrada,
} from "@/server/entrada/testes/falsas";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { POST as trocar } from "./apelido/route";
import { GET, PATCH } from "./route";

let base: Falsas;
let entrada: FalsasDaEntrada;
beforeEach(() => {
  base = criarFalsas();
  entrada = criarFalsasDaEntrada(base);
  usarDependencias(base);
  usarDependenciasDaEntrada(entrada);
  entrada.dados.configs.set(ESCRITORIO_A, {
    apelido: "aurora-3f9a",
    emailLigado: true,
    retencaoDias: 30,
    diaPedido: 5,
    pedidoLigado: false,
  });
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaEntrada(null);
});

const nada = comParametros({});
const atualizar = (corpo: unknown) =>
  PATCH(requisicao("/api/v1/entrada", { metodo: "PATCH", corpo }), nada);
const novoApelido = (corpo: unknown = {}) =>
  trocar(requisicao("/api/v1/entrada/apelido", { metodo: "POST", corpo }), nada);

describe("GET /api/v1/entrada", () => {
  it("qualquer papel vê o endereço, a retenção e o que entrou pelo e-mail no mês", async () => {
    entrada.dados.notasDoMesPeloEmail = 12;
    base.entrarComo("leitura");
    const resposta = await GET(requisicao("/api/v1/entrada"), nada);
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({
      endereco: `aurora-3f9a@notas.${DOMINIO_DO_EMAIL}`,
      apelido: "aurora-3f9a",
      emailLigado: true,
      retencaoDias: 30,
      diaPedido: 5,
      pedidoLigado: false,
      notasDoMesPeloEmail: 12,
    });
  });

  it("sem sessão responde 401", async () => {
    expect((await GET(requisicao("/api/v1/entrada"), nada)).status).toBe(401);
  });
});

describe("PATCH /api/v1/entrada", () => {
  it("só o dono altera: muda a retenção e desliga o e-mail", async () => {
    base.entrarComo("dono");
    const resposta = await atualizar({ retencaoDias: 90, emailLigado: false });
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toMatchObject({ retencaoDias: 90, emailLigado: false });
    expect(entrada.dados.configs.get(ESCRITORIO_A)).toMatchObject({
      retencaoDias: 90,
      emailLigado: false,
    });
  });

  it("analista e leitura recebem 403 e nada muda", async () => {
    for (const papel of ["analista", "leitura"] as const) {
      base.entrarComo(papel);
      expect((await atualizar({ retencaoDias: 90 })).status).toBe(403);
    }
    expect(entrada.dados.configs.get(ESCRITORIO_A)!.retencaoDias).toBe(30);
  });

  it("recusa retenção fora de 30/60/90, dia fora de 1 a 28, campo desconhecido e corpo vazio", async () => {
    base.entrarComo("dono");
    for (const corpo of [
      { retencaoDias: 45 },
      { diaPedido: 29 },
      { diaPedido: 0 },
      { apelido: "x" },
      {},
    ]) {
      expect((await atualizar(corpo)).status).toBe(400);
    }
  });
});

describe("POST /api/v1/entrada/apelido", () => {
  it("o dono troca o apelido e o endereço antigo deixa de existir", async () => {
    base.entrarComo("dono");
    const resposta = await novoApelido({ base: "contabil-aurora" });
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.apelido).toMatch(/^contabil-aurora-/);
    expect(dados.apelido).not.toBe("aurora-3f9a");
    expect(await entrada.servidor.escritorioPorApelido("aurora-3f9a")).toBeNull();
  });

  it("analista recebe 403 e base fora do padrão recebe 400", async () => {
    base.entrarComo("analista");
    expect((await novoApelido()).status).toBe(403);
    base.entrarComo("dono");
    expect((await novoApelido({ base: "Com Espaço" })).status).toBe(400);
  });
});
