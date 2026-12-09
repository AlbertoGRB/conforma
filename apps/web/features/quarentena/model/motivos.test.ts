import { describe, expect, it } from "vitest";
import { MOTIVOS_LIBERAVEIS, MOTIVOS_QUARENTENA } from "@/shared/contratos/v1-entrada";
import { EXPLICACAO_DO_MOTIVO, ROTULO_DO_MOTIVO, podeLiberar } from "./motivos";

describe("motivos da quarentena", () => {
  it("todo motivo tem rótulo e texto próprios", () => {
    for (const motivo of MOTIVOS_QUARENTENA) {
      expect(ROTULO_DO_MOTIVO[motivo]).toBeTruthy();
      expect(EXPLICACAO_DO_MOTIVO[motivo]).toBeTruthy();
    }
    expect(new Set(Object.values(ROTULO_DO_MOTIVO)).size).toBe(MOTIVOS_QUARENTENA.length);
  });

  it("só os motivos liberáveis do contrato podem ser liberados", () => {
    for (const motivo of MOTIVOS_QUARENTENA) {
      expect(podeLiberar(motivo)).toBe((MOTIVOS_LIBERAVEIS as readonly string[]).includes(motivo));
    }
    expect(podeLiberar("nao_e_nota")).toBe(false);
    expect(podeLiberar("cnpj_fora_da_carteira")).toBe(true);
  });
});
