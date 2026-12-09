import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaIa } from "@/server/ia/dependencias";
import { criarFalsasDaIa, type FalsasDaIa } from "@/server/ia/testes/falsas";
import { comParametros, criarFalsas, requisicao, type Falsas } from "@/server/testes/falsas";
import { GET, PATCH } from "./route";
import { GET as uso } from "./uso/route";

let falsas: Falsas;
let ia: FalsasDaIa;
beforeEach(() => {
  falsas = criarFalsas();
  ia = criarFalsasDaIa();
  usarDependencias(falsas);
  usarDependenciasDaIa(ia);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaIa(null);
});

const nada = comParametros({});
const atualizar = (corpo: unknown) =>
  PATCH(requisicao("/api/v1/ia", { metodo: "PATCH", corpo }), nada);

describe("GET /api/v1/ia", () => {
  it("devolve a configuração, o modelo, o teto e o uso do mês", async () => {
    falsas.entrarComo("leitura");
    ia.estado.config = { ligada: true, tom: "formal" };
    ia.estado.uso = [
      { mes: "2026-11-01", chamadas: 42, reservas: 3 },
      { mes: "2026-10-01", chamadas: 900, reservas: 10 },
    ];
    const resposta = await GET(requisicao("/api/v1/ia"), nada);
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({
      ligada: true,
      tom: "formal",
      modelo: "gpt-5.4-mini",
      teto: 2000,
      usadoNoMes: 42,
    });
  });

  it("sem uso no mês, devolve zero", async () => {
    falsas.entrarComo("analista");
    const { dados } = await (await GET(requisicao("/api/v1/ia"), nada)).json();
    expect(dados.usadoNoMes).toBe(0);
  });

  it("responde 401 sem sessão", async () => {
    expect((await GET(requisicao("/api/v1/ia"), nada)).status).toBe(401);
  });
});

describe("PATCH /api/v1/ia", () => {
  it("o dono liga, desliga e muda o tom", async () => {
    falsas.entrarComo("dono");
    const resposta = await atualizar({ ligada: false, tom: "formal" });
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toMatchObject({ ligada: false, tom: "formal" });
    expect(ia.estado.config).toEqual({ ligada: false, tom: "formal" });
  });

  it("aceita só um dos campos e mantém o outro", async () => {
    falsas.entrarComo("dono");
    ia.estado.config = { ligada: true, tom: "formal" };
    await atualizar({ ligada: false });
    expect(ia.estado.config).toEqual({ ligada: false, tom: "formal" });
  });

  it.each(["analista", "leitura"] as const)("%s recebe 403 e nada muda", async (papel) => {
    falsas.entrarComo(papel);
    const resposta = await atualizar({ ligada: false });
    expect(resposta.status).toBe(403);
    expect(ia.estado.config.ligada).toBe(true);
  });

  it.each([{}, { tom: "gritando" }, { ligada: "sim" }, { ligada: true, extra: 1 }])(
    "recusa o corpo %j com 400",
    async (corpo) => {
      falsas.entrarComo("dono");
      expect((await atualizar(corpo)).status).toBe(400);
    },
  );

  it("recusa Origin de outro site", async () => {
    falsas.entrarComo("dono");
    const resposta = await PATCH(
      requisicao("/api/v1/ia", {
        metodo: "PATCH",
        corpo: { ligada: false },
        cabecalhos: { origin: "https://site-malvado.test" },
      }),
      nada,
    );
    expect(resposta.status).toBe(403);
  });
});

describe("GET /api/v1/ia/uso", () => {
  it("devolve os meses com chamadas e textos de reserva", async () => {
    falsas.entrarComo("analista");
    ia.estado.uso = [{ mes: "2026-11-01", chamadas: 5, reservas: 1 }];
    const resposta = await uso(requisicao("/api/v1/ia/uso"), nada);
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({
      meses: [{ mes: "2026-11-01", chamadas: 5, reservas: 1 }],
    });
  });

  it("responde 401 sem sessão", async () => {
    expect((await uso(requisicao("/api/v1/ia/uso"), nada)).status).toBe(401);
  });
});
