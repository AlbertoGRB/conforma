import { describe, expect, it } from "vitest";
import {
  formatarData,
  formatarDataHora,
  formatarMoeda,
  formatarTelefone,
  iniciais,
  telefoneParaE164,
} from "./formatacao";

describe("formatacao", () => {
  it("data em dd/MM/yyyy sem depender do fuso", () => {
    expect(formatarData("2026-11-24T12:00:00.000Z")).toBe("24/11/2026");
    expect(formatarData("2026-01-05")).toBe("05/01/2026");
  });

  it("dinheiro em R$ 1.234,56", () => {
    expect(formatarMoeda(1234.56).replace(/\s/g, " ")).toBe("R$ 1.234,56");
  });

  it("iniciais com até duas letras", () => {
    expect(iniciais("Contábil Aurora")).toBe("CA");
    expect(iniciais("Marina")).toBe("M");
    expect(iniciais("  ")).toBe("?");
  });

  it("telefone vira E.164 com DDI 55 por padrão", () => {
    expect(telefoneParaE164("(11) 91234-5678")).toBe("+5511912345678");
    expect(telefoneParaE164("+55 11 91234-5678")).toBe("+5511912345678");
    expect(telefoneParaE164("")).toBeUndefined();
  });

  it("telefone E.164 volta formatado", () => {
    expect(formatarTelefone("+5511912345678")).toBe("(11) 91234-5678");
    expect(formatarTelefone("+551133334444")).toBe("(11) 3333-4444");
    expect(formatarTelefone("+14155550100")).toBe("+14155550100");
  });
});

describe("formatarDataHora", () => {
  it("escreve dd/MM/yyyy HH:mm no horário de São Paulo", () => {
    expect(formatarDataHora("2026-11-24T17:05:00.000Z")).toBe("24/11/2026 14:05");
    expect(formatarDataHora("2026-11-24T03:00:00.000Z")).toBe("24/11/2026 00:00");
  });
});
