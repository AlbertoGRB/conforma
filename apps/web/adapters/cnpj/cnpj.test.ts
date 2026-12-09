import { cnpjValido } from "@conforma/dominio/cnpj";
import { describe, expect, it, vi } from "vitest";
import brasilapi from "./fixtures/brasilapi.json" with { type: "json" };
import minhaReceita from "./fixtures/minha-receita.json" with { type: "json" };
import opencnpj from "./fixtures/opencnpj.json" with { type: "json" };
import { comCache, type CacheCnpj } from "./cache";
import { criarConsultaCnpj, fontesPadrao } from "./cadeia";

const CNPJ_NUMERICO = "11222333000181";
const CNPJ_ALFANUMERICO = "12ABC34501DE35";
const AGORA = new Date("2026-11-24T12:00:00.000Z");
const DIA_MS = 24 * 60 * 60 * 1000;

type Roteiro = Record<string, () => Response | Promise<Response>>;

/** fetch falso: escolhe a resposta gravada pelo endereço (a API real nunca é chamada). */
function fetchGravado(roteiro: Roteiro) {
  return vi.fn(async (url: string | URL | Request, inicio?: RequestInit) => {
    const endereco = String(url);
    const chave = Object.keys(roteiro).find((prefixo) => endereco.startsWith(prefixo));
    if (!chave) throw new Error(`endereço fora do roteiro: ${endereco}`);
    if (inicio?.signal?.aborted) throw new DOMException("abortado", "AbortError");
    return roteiro[chave]!();
  });
}

const BRASIL = "https://brasilapi.com.br/api/cnpj/v1/";
const OPEN = "https://api.opencnpj.org/";
const MINHA = "https://minhareceita.org/";
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

function consulta(roteiro: Roteiro, tempoMaximoMs = 3000) {
  const chamar = fetchGravado(roteiro);
  return {
    chamar,
    consulta: criarConsultaCnpj({
      fontes: fontesPadrao(chamar),
      tempoMaximoMs,
      agora: () => AGORA,
    }),
  };
}

describe("os CNPJs de teste", () => {
  it("são válidos, o numérico e o alfanumérico da IN", () => {
    expect(cnpjValido(CNPJ_NUMERICO)).toBe(true);
    expect(cnpjValido(CNPJ_ALFANUMERICO)).toBe(true);
  });
});

describe("cadeia BrasilAPI, OpenCNPJ e Minha Receita", () => {
  it("1. a primeira fonte responde e as outras nem são chamadas", async () => {
    const { consulta: c, chamar } = consulta({
      [BRASIL]: () => json(brasilapi),
      [OPEN]: () => json(opencnpj),
      [MINHA]: () => json(minhaReceita),
    });
    const resultado = await c.consultarDetalhado(CNPJ_NUMERICO);
    expect(resultado).toEqual({
      situacao: "achou",
      dados: {
        cnpj: CNPJ_NUMERICO,
        razaoSocial: "EMPRESA FICTICIA COMERCIO LTDA",
        nomeFantasia: "LOJA FICTICIA",
        uf: "SP",
        municipioIbge: "3550308",
        situacaoCadastral: "ATIVA",
        simples: true,
        mei: false,
        fonte: "brasilapi",
        consultadoEm: AGORA.toISOString(),
      },
    });
    expect(chamar).toHaveBeenCalledTimes(1);
    expect(String(chamar.mock.calls[0]![0])).toBe(`${BRASIL}${CNPJ_NUMERICO}`);
  });

  it("2. a primeira dá 5xx e a segunda responde", async () => {
    const { consulta: c, chamar } = consulta({
      [BRASIL]: () => new Response("erro", { status: 503 }),
      [OPEN]: () => json(opencnpj),
    });
    const resultado = await c.consultarDetalhado(CNPJ_ALFANUMERICO);
    expect(resultado.situacao).toBe("achou");
    if (resultado.situacao !== "achou") return;
    expect(resultado.dados).toMatchObject({
      razaoSocial: "EMPRESA ALFANUMERICA FICTICIA SA",
      nomeFantasia: null,
      uf: "MG",
      municipioIbge: null,
      situacaoCadastral: "Ativa",
      simples: false,
      mei: false,
      fonte: "opencnpj",
    });
    expect(chamar).toHaveBeenCalledTimes(2);
  });

  it("3. a primeira estoura o tempo e a segunda responde", async () => {
    const demorada = (url: string | URL | Request, inicio?: RequestInit) =>
      new Promise<Response>((_resolve, rejeitar) => {
        inicio?.signal?.addEventListener("abort", () =>
          rejeitar(new DOMException("tempo esgotado", "TimeoutError")),
        );
        void url;
      });
    const chamar = vi.fn(async (url: string | URL | Request, inicio?: RequestInit) =>
      String(url).startsWith(BRASIL) ? demorada(url, inicio) : json(opencnpj),
    );
    const c = criarConsultaCnpj({
      fontes: fontesPadrao(chamar),
      tempoMaximoMs: 40,
      agora: () => AGORA,
    });
    const resultado = await c.consultarDetalhado(CNPJ_NUMERICO);
    expect(resultado.situacao).toBe("achou");
    if (resultado.situacao === "achou") expect(resultado.dados.fonte).toBe("opencnpj");
  });

  it("4. as três falham: consultar devolve null e o detalhe diz indisponível", async () => {
    const roteiro: Roteiro = {
      [BRASIL]: () => new Response("x", { status: 500 }),
      [OPEN]: () => new Response("x", { status: 429 }),
      [MINHA]: () => {
        throw new Error("rede fora");
      },
    };
    const { consulta: c } = consulta(roteiro);
    expect(await c.consultar(CNPJ_NUMERICO)).toBeNull();
    expect(await c.consultarDetalhado(CNPJ_NUMERICO)).toEqual({ situacao: "indisponivel" });
  });

  it("5. o QSA (nome de sócio) nunca aparece no resultado, de nenhuma fonte", async () => {
    for (const [prefixo, fixture] of [
      [BRASIL, brasilapi],
      [OPEN, opencnpj],
      [MINHA, minhaReceita],
    ] as const) {
      const roteiro: Roteiro = {
        [BRASIL]: () => new Response("x", { status: 500 }),
        [OPEN]: () => new Response("x", { status: 500 }),
        [MINHA]: () => new Response("x", { status: 500 }),
        [prefixo]: () => json(fixture),
      };
      const { consulta: c } = consulta(roteiro);
      const dados = await c.consultar(CNPJ_NUMERICO);
      expect(dados).not.toBeNull();
      const texto = JSON.stringify(dados);
      expect(texto).not.toMatch(/SOCI[OA]|qsa|QSA|PESSOA/);
    }
  });

  it("a Minha Receita atende quando as duas primeiras não acham, com regime MEI nos dados", async () => {
    const { consulta: c } = consulta({
      [BRASIL]: () => json({ message: "nao achei" }, 404),
      [OPEN]: () => new Response("x", { status: 502 }),
      [MINHA]: () => json(minhaReceita),
    });
    const dados = await c.consultar(CNPJ_NUMERICO);
    expect(dados).toMatchObject({
      fonte: "minha-receita",
      simples: true,
      mei: true,
      municipioIbge: "3304557",
    });
  });

  it("CNPJ alfanumérico: o código vai para a fonte em maiúsculas e uma fonte que não conhece cede a vez", async () => {
    const { consulta: c, chamar } = consulta({
      [BRASIL]: () => json({ message: "CNPJ não encontrado" }, 404),
      [OPEN]: () => json(opencnpj),
    });
    const resultado = await c.consultarDetalhado(CNPJ_ALFANUMERICO);
    expect(resultado.situacao).toBe("achou");
    expect(String(chamar.mock.calls[0]![0])).toBe(`${BRASIL}${CNPJ_ALFANUMERICO}`);
  });

  it("todas as fontes dizem que não existe: não achou (diferente de indisponível)", async () => {
    const { consulta: c } = consulta({
      [BRASIL]: () => json({}, 404),
      [OPEN]: () => json({}, 404),
      [MINHA]: () => json({}, 404),
    });
    expect(await c.consultarDetalhado(CNPJ_NUMERICO)).toEqual({ situacao: "nao_achou" });
    expect(await c.consultar(CNPJ_NUMERICO)).toBeNull();
  });

  it("resposta sem razão social conta como falha da fonte", async () => {
    const { consulta: c } = consulta({
      [BRASIL]: () => json({ cnpj: CNPJ_NUMERICO }),
      [OPEN]: () => json(opencnpj),
    });
    const dados = await c.consultar(CNPJ_NUMERICO);
    expect(dados?.fonte).toBe("opencnpj");
  });
});

describe("cache de 7 dias", () => {
  function cacheEmMemoria() {
    const guardado = new Map<
      string,
      { dados: Parameters<CacheCnpj["gravar"]>[1]; consultadoEm: Date }
    >();
    const cache: CacheCnpj = {
      ler: vi.fn(async (cnpj) => guardado.get(cnpj) ?? null),
      gravar: vi.fn(async (cnpj, dados, agora) => {
        guardado.set(cnpj, { dados, consultadoEm: agora });
      }),
    };
    return { cache, guardado };
  }

  const montar = (agora: () => Date, cache: CacheCnpj) => {
    const chamar = fetchGravado({ [BRASIL]: () => json(brasilapi) });
    const base = criarConsultaCnpj({ fontes: fontesPadrao(chamar), tempoMaximoMs: 3000, agora });
    return { chamar, consulta: comCache(base, cache, agora) };
  };

  it("a segunda consulta sai do cache, sem chamar nenhuma fonte", async () => {
    const { cache } = cacheEmMemoria();
    const { consulta: c, chamar } = montar(() => AGORA, cache);
    await c.consultarDetalhado(CNPJ_NUMERICO);
    const de_novo = await c.consultarDetalhado(CNPJ_NUMERICO);
    expect(de_novo.situacao).toBe("achou");
    expect(chamar).toHaveBeenCalledTimes(1);
    expect(cache.gravar).toHaveBeenCalledTimes(1);
  });

  it("depois de 7 dias consulta de novo", async () => {
    const { cache, guardado } = cacheEmMemoria();
    const primeira = montar(() => AGORA, cache);
    await primeira.consulta.consultarDetalhado(CNPJ_NUMERICO);
    const oitoDiasDepois = () => new Date(AGORA.getTime() + 8 * DIA_MS);
    const segunda = montar(oitoDiasDepois, cache);
    await segunda.consulta.consultarDetalhado(CNPJ_NUMERICO);
    expect(segunda.chamar).toHaveBeenCalledTimes(1);
    expect(guardado.get(CNPJ_NUMERICO)?.consultadoEm).toEqual(oitoDiasDepois());
  });

  it("aos 6 dias ainda vale", async () => {
    const { cache } = cacheEmMemoria();
    await montar(() => AGORA, cache).consulta.consultarDetalhado(CNPJ_NUMERICO);
    const seisDiasDepois = montar(() => new Date(AGORA.getTime() + 6 * DIA_MS), cache);
    await seisDiasDepois.consulta.consultarDetalhado(CNPJ_NUMERICO);
    expect(seisDiasDepois.chamar).not.toHaveBeenCalled();
  });

  it("cache fora do ar não derruba a consulta", async () => {
    const cache: CacheCnpj = {
      ler: async () => {
        throw new Error("banco fora");
      },
      gravar: async () => {
        throw new Error("banco fora");
      },
    };
    const { consulta: c } = montar(() => AGORA, cache);
    expect((await c.consultarDetalhado(CNPJ_NUMERICO)).situacao).toBe("achou");
  });

  it("não guarda o que não achou nem o que estava indisponível", async () => {
    const { cache } = cacheEmMemoria();
    const chamar = fetchGravado({
      [BRASIL]: () => new Response("x", { status: 500 }),
      [OPEN]: () => new Response("x", { status: 500 }),
      [MINHA]: () => new Response("x", { status: 500 }),
    });
    const base = criarConsultaCnpj({
      fontes: fontesPadrao(chamar),
      tempoMaximoMs: 3000,
      agora: () => AGORA,
    });
    await comCache(base, cache, () => AGORA).consultarDetalhado(CNPJ_NUMERICO);
    expect(cache.gravar).not.toHaveBeenCalled();
  });
});

describe("endereço base de cada fonte", () => {
  it("vem do ambiente quando informado e cai no endereço público quando não", async () => {
    const chamar = fetchGravado({
      "http://127.0.0.1:4010/brasilapi/": () => json(brasilapi),
      [OPEN]: () => json(opencnpj),
    });
    const c = criarConsultaCnpj({
      fontes: fontesPadrao(chamar, { brasilapi: "http://127.0.0.1:4010/brasilapi/" }),
      tempoMaximoMs: 3000,
      agora: () => AGORA,
    });
    await c.consultarDetalhado(CNPJ_NUMERICO);
    expect(String(chamar.mock.calls[0]![0])).toBe(
      `http://127.0.0.1:4010/brasilapi/${CNPJ_NUMERICO}`,
    );

    const padrao = fetchGravado({ [BRASIL]: () => json(brasilapi) });
    await criarConsultaCnpj({
      fontes: fontesPadrao(padrao),
      tempoMaximoMs: 3000,
      agora: () => AGORA,
    }).consultarDetalhado(CNPJ_NUMERICO);
    expect(String(padrao.mock.calls[0]![0])).toBe(`${BRASIL}${CNPJ_NUMERICO}`);
  });
});
