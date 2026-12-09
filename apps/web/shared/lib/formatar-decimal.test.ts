import { describe, expect, it } from "vitest";
import {
  decimaisDiferem,
  formatarNumero,
  formatarPercentual,
  formatarReais,
} from "./formatar-decimal";

describe("formatar-decimal", () => {
  it("formata reais por texto, sem passar por number", () => {
    expect(formatarReais("1234.56")).toBe("R$ 1.234,56");
    expect(formatarReais("0")).toBe("R$ 0,00");
    expect(formatarReais("3006.3")).toBe("R$ 3.006,30");
    expect(formatarReais("-12.5")).toBe("-R$ 12,50");
    expect(formatarReais("9007199254740993.01")).toBe("R$ 9.007.199.254.740.993,01");
  });

  it("arredonda para o centavo (meio para cima) quando vem com mais casas", () => {
    expect(formatarReais("20.8420")).toBe("R$ 20,84");
    expect(formatarReais("20.845")).toBe("R$ 20,85");
    expect(formatarReais("0.999")).toBe("R$ 1,00");
  });

  it("diz que não há valor em vez de inventar zero", () => {
    expect(formatarReais(null)).toBe("Não informado");
    expect(formatarNumero(null)).toBe("Não informado");
  });

  it("número sem símbolo e percentual", () => {
    expect(formatarNumero("2315.79")).toBe("2.315,79");
    expect(formatarPercentual("0.90")).toBe("0,90%");
    expect(formatarPercentual(null)).toBe("Não informado");
  });

  it("compara decimais ignorando zeros à direita", () => {
    expect(decimaisDiferem("27.06", "27.05")).toBe(true);
    expect(decimaisDiferem("27.50", "27.5")).toBe(false);
    expect(decimaisDiferem(null, "1")).toBe(true);
    expect(decimaisDiferem(null, null)).toBe(false);
  });
});
