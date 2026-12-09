import { describe, expect, it } from "vitest";
import { caminhoDaFontePermitido, PASTA_DAS_FONTES } from "./gerador-pdf.ts";

describe("política de acesso local do gerador de PDF", () => {
  it("aceita só arquivo dentro da pasta das fontes", () => {
    expect(caminhoDaFontePermitido(`${PASTA_DAS_FONTES}IBMPlexSans-Regular.ttf`)).toBe(true);
  });

  it("recusa a saída da pasta por ..", () => {
    expect(caminhoDaFontePermitido(`${PASTA_DAS_FONTES}../x`)).toBe(false);
    expect(caminhoDaFontePermitido(`${PASTA_DAS_FONTES}../../.env`)).toBe(false);
    expect(caminhoDaFontePermitido(`${PASTA_DAS_FONTES}sub/../../x`)).toBe(false);
  });

  it("recusa pasta irmã com o mesmo prefixo e a própria pasta", () => {
    expect(caminhoDaFontePermitido(`${PASTA_DAS_FONTES.slice(0, -1)}-outra/x.ttf`)).toBe(false);
    expect(caminhoDaFontePermitido(PASTA_DAS_FONTES)).toBe(false);
  });
});
