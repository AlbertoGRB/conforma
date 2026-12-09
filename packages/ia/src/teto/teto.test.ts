import { describe, expect, it } from "vitest";
import { TETO_MENSAL_DE_TEXTOS as doContratoDoWeb } from "../../../../apps/web/shared/contratos/v1-ia.ts";
import { TETO_MENSAL_DE_TEXTOS } from "./index.ts";

describe("teto mensal de textos da IA", () => {
  it("vale 2.000 por escritório", () => {
    expect(TETO_MENSAL_DE_TEXTOS).toBe(2000);
  });

  it("o contrato do web lê o mesmo valor, não uma cópia", () => {
    expect(doContratoDoWeb).toBe(TETO_MENSAL_DE_TEXTOS);
  });
});
