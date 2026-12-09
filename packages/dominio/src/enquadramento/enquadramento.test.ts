import { describe, expect, it } from "vitest";
import { ENQUADRAMENTOS, enquadramentoPadrao, regimeDoEnquadramento } from "./index.ts";

describe("regimeDoEnquadramento", () => {
  it("Lucro Real, Lucro Presumido e o a definir são regime regular", () => {
    expect(regimeDoEnquadramento("lucro_real")).toBe("regular");
    expect(regimeDoEnquadramento("lucro_presumido")).toBe("regular");
    expect(regimeDoEnquadramento("real_ou_presumido")).toBe("regular");
  });

  it("o Simples híbrido continua no regime Simples", () => {
    expect(regimeDoEnquadramento("simples")).toBe("simples");
    expect(regimeDoEnquadramento("simples_hibrido")).toBe("simples");
  });

  it("MEI é MEI", () => {
    expect(regimeDoEnquadramento("mei")).toBe("mei");
  });
});

describe("enquadramentoPadrao", () => {
  it("sem detalhe, o regular fica a definir entre Real e Presumido", () => {
    expect(enquadramentoPadrao("regular")).toBe("real_ou_presumido");
  });

  it("o Simples sem detalhe é o Simples comum, com IBS e CBS no DAS", () => {
    expect(enquadramentoPadrao("simples")).toBe("simples");
  });

  it("MEI é MEI", () => {
    expect(enquadramentoPadrao("mei")).toBe("mei");
  });

  it("o padrão de cada regime volta para o mesmo regime", () => {
    for (const regime of ["regular", "simples", "mei"] as const) {
      expect(regimeDoEnquadramento(enquadramentoPadrao(regime))).toBe(regime);
    }
  });
});

it("a lista segue a ordem da tela e do banco", () => {
  expect(ENQUADRAMENTOS).toEqual([
    "lucro_real",
    "lucro_presumido",
    "real_ou_presumido",
    "simples",
    "simples_hibrido",
    "mei",
  ]);
});
