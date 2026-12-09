import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usarLeitorDaTela, type LeitorDaTela } from "@/server/ajuda/servico";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaIa } from "@/server/ia/dependencias";
import { criarFalsasDaIa, type FalsasDaIa } from "@/server/ia/testes/falsas";
import { comParametros, criarFalsas, requisicao, type Falsas } from "@/server/testes/falsas";
import { POST } from "./route";

let falsas: Falsas;
let ia: FalsasDaIa;
let leitor: ReturnType<typeof vi.fn<LeitorDaTela>>;
beforeEach(() => {
  falsas = criarFalsas();
  ia = criarFalsasDaIa();
  usarDependencias(falsas);
  usarDependenciasDaIa(ia);
  leitor = vi.fn<LeitorDaTela>(async () => ({ fatos: ["Pendências abertas: 2"], nomes: [] }));
  usarLeitorDaTela(leitor);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaIa(null);
  usarLeitorDaTela(null);
});

const perguntar = (corpo: unknown) =>
  POST(requisicao("/api/v1/ajuda/perguntas", { metodo: "POST", corpo }), comParametros({}));

describe("POST /api/v1/ajuda/perguntas", () => {
  it.each(["dono", "analista", "leitura"] as const)(
    "%s pergunta e recebe a explicação",
    async (papel) => {
      falsas.entrarComo(papel);
      ia.explicar("Esta tela tem {numero_1} pendências abertas.");
      const resposta = await perguntar({ tela: "painel", pergunta: "O que esta tela mostra?" });
      expect(resposta.status).toBe(200);
      expect((await resposta.json()).dados).toEqual({
        resposta: "Esta tela tem 2 pendências abertas.",
        origem: "ia",
        motivo: null,
        perguntaPronta: null,
      });
    },
  );

  it("o leitor recebe a sessão da pessoa e o recurso da tela", async () => {
    falsas.entrarComo("analista");
    const recursoId = "33333333-3333-4333-8333-333333333301";
    await perguntar({ tela: "nota", recursoId, competencia: "2026-11", pergunta: "Por quê?" });
    expect(leitor).toHaveBeenCalledWith(expect.objectContaining({ papel: "analista" }), {
      tela: "nota",
      recursoId,
      competencia: "2026-11",
      pergunta: "Por quê?",
    });
  });

  it("conta suspensa ainda tira dúvida: pergunta não altera dado", async () => {
    falsas.entrarComo("dono");
    falsas.plano.situacao = "suspensa";
    expect((await perguntar({ tela: "plano", pergunta: "Como reativo?" })).status).toBe(200);
  });

  it.each([
    {},
    { tela: "painel" },
    { tela: "outra", pergunta: "Oi?" },
    { tela: "painel", pergunta: "x" },
    { tela: "painel", pergunta: "a".repeat(501) },
    { tela: "nota", recursoId: "nao-e-uuid", pergunta: "Oi?" },
    { tela: "painel", competencia: "2026-13", pergunta: "Oi?" },
    { tela: "painel", pergunta: "Oi?", extra: true },
  ])("recusa o corpo %j com 400", async (corpo) => {
    falsas.entrarComo("dono");
    expect((await perguntar(corpo)).status).toBe(400);
    expect(ia.explicadorFalso.explicar).not.toHaveBeenCalled();
  });

  it("responde 401 sem sessão", async () => {
    expect((await perguntar({ tela: "painel", pergunta: "Oi?" })).status).toBe(401);
  });

  it("recusa Origin de outro site", async () => {
    falsas.entrarComo("dono");
    const resposta = await POST(
      requisicao("/api/v1/ajuda/perguntas", {
        metodo: "POST",
        corpo: { tela: "painel", pergunta: "Oi?" },
        cabecalhos: { origin: "https://site-malvado.test" },
      }),
      comParametros({}),
    );
    expect(resposta.status).toBe(403);
  });
});
