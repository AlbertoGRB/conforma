import { describe, expect, it } from "vitest";
import { filtrosDaUrl, paraQueryString } from "./filtros";

describe("filtrosDaUrl", () => {
  it("lê filtros e página da query string e ignora o texto de busca (q)", () => {
    const filtros = filtrosDaUrl(
      new URLSearchParams(
        "q=ponte&regime=simples&enquadramento=simples_hibrido&situacao=pausado&responsavel=0b0d2a64-7a3e-4c36-9d3e-1d5f6f0a0001&pagina=3",
      ),
    );
    expect(filtros).toEqual({
      regime: "simples",
      enquadramento: "simples_hibrido",
      situacao: "pausado",
      responsavel: "0b0d2a64-7a3e-4c36-9d3e-1d5f6f0a0001",
      pagina: 3,
    });
  });

  it("ignora valor que o contrato não aceita", () => {
    const filtros = filtrosDaUrl(
      new URLSearchParams(
        "regime=outro&enquadramento=presumido&situacao=x&responsavel=abc&pagina=-2",
      ),
    );
    expect(filtros).toEqual({ pagina: 1 });
  });

  it("sem nada na URL, é a primeira página sem filtro", () => {
    expect(filtrosDaUrl(new URLSearchParams())).toEqual({ pagina: 1 });
  });
});

describe("paraQueryString", () => {
  it("só escreve o que foi escolhido e omite a página 1", () => {
    expect(paraQueryString({ pagina: 1 })).toBe("");
    expect(paraQueryString({ q: " ponte ", regime: "mei", pagina: 2 })).toBe(
      "q=ponte&regime=mei&pagina=2",
    );
    expect(paraQueryString({ enquadramento: "lucro_real", pagina: 1 })).toBe(
      "enquadramento=lucro_real",
    );
  });
});
