import { describe, expect, it } from "vitest";
import {
  atualizarEntradaEntrada,
  criarLinkEnvioEntrada,
  criarLoteEntrada,
  TAMANHO_MAXIMO_DO_LOTE,
  tokenDoLink,
} from "./v1-entrada";
import { atualizarIaEntrada } from "./v1-ia";
import { assinarEntrada } from "./v1-plano";
import {
  atualizarWhatsappEntrada,
  conectarWhatsappEntrada,
  testeWhatsappEntrada,
} from "./v1-whatsapp";

const zip = (tamanho: number) => ({ nome: "notas.zip", tipo: "application/zip" as const, tamanho });

describe("contratos da onda 2", () => {
  it("lote: aceita ZIP ou XML soltos até 100 MB somados", () => {
    expect(criarLoteEntrada.safeParse({ arquivos: [zip(1024)] }).success).toBe(true);
    expect(
      criarLoteEntrada.safeParse({ arquivos: [zip(TAMANHO_MAXIMO_DO_LOTE), zip(1)] }).success,
    ).toBe(false);
    expect(criarLoteEntrada.safeParse({ arquivos: [] }).success).toBe(false);
    expect(
      criarLoteEntrada.safeParse({ arquivos: [{ ...zip(10), tipo: "application/pdf" }] }).success,
    ).toBe(false);
  });

  it("entrada: retenção só 30, 60 ou 90 e corpo vazio recusado", () => {
    expect(atualizarEntradaEntrada.safeParse({ retencaoDias: 60 }).success).toBe(true);
    expect(atualizarEntradaEntrada.safeParse({ retencaoDias: 45 }).success).toBe(false);
    expect(atualizarEntradaEntrada.safeParse({}).success).toBe(false);
  });

  it("link: validade 5, 10 ou 30 dias e token de 32 bytes em base64url", () => {
    expect(criarLinkEnvioEntrada.safeParse({ validadeDias: 10 }).success).toBe(true);
    expect(criarLinkEnvioEntrada.safeParse({ validadeDias: 7 }).success).toBe(false);
    expect(tokenDoLink.safeParse("a".repeat(43)).success).toBe(true);
    expect(tokenDoLink.safeParse("a".repeat(42)).success).toBe(false);
    expect(tokenDoLink.safeParse(`${"a".repeat(42)}/`).success).toBe(false);
  });

  it("plano: só os três códigos", () => {
    expect(assinarEntrada.safeParse({ plano: "escritorio" }).success).toBe(true);
    expect(assinarEntrada.safeParse({ plano: "premium" }).success).toBe(false);
  });

  it("whatsapp: confirmação obrigatória, teto até 150, janela em ordem e telefone E.164", () => {
    expect(conectarWhatsappEntrada.safeParse({ confirmoNumeroDedicado: false }).success).toBe(
      false,
    );
    expect(atualizarWhatsappEntrada.safeParse({ tetoDiario: 151 }).success).toBe(false);
    expect(
      atualizarWhatsappEntrada.safeParse({ janela: { inicio: "20:00", fim: "08:00" } }).success,
    ).toBe(false);
    expect(
      atualizarWhatsappEntrada.safeParse({ janela: { inicio: "08:00", fim: "20:00" } }).success,
    ).toBe(true);
    expect(testeWhatsappEntrada.safeParse({ telefone: "11999990000" }).success).toBe(false);
  });

  it("ia: tom formal ou próximo e corpo vazio recusado", () => {
    expect(atualizarIaEntrada.safeParse({ tom: "formal" }).success).toBe(true);
    expect(atualizarIaEntrada.safeParse({ tom: "informal" }).success).toBe(false);
    expect(atualizarIaEntrada.safeParse({}).success).toBe(false);
  });
});
