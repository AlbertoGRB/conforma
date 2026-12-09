import { describe, expect, it } from "vitest";
import { cnpjValido, formatarCnpj, normalizarCnpj, regimeDoCadastro } from "./index.ts";

describe("normalizarCnpj", () => {
  it("tira máscara e espaço", () => {
    expect(normalizarCnpj(" 11.222.333/0001-81 ")).toBe("11222333000181");
  });

  it("passa letras para maiúsculas", () => {
    expect(normalizarCnpj("12.abc.345/01de-35")).toBe("12ABC34501DE35");
  });

  it("recusa 13 e 15 posições", () => {
    expect(normalizarCnpj("1122233300018")).toBeNull();
    expect(normalizarCnpj("112223330001811")).toBeNull();
  });

  it("recusa letra nos dígitos verificadores e caractere estranho", () => {
    expect(normalizarCnpj("12ABC34501DE3A")).toBeNull();
    expect(normalizarCnpj("12ABC34501D#35")).toBeNull();
  });
});

describe("cnpjValido", () => {
  it("aceita CNPJ numérico com dígito certo", () => {
    expect(cnpjValido("11222333000181")).toBe(true);
    expect(cnpjValido("00000000000191")).toBe(true);
  });

  it("aceita o exemplo alfanumérico da IN RFB 2.229/2024", () => {
    expect(cnpjValido("12ABC34501DE35")).toBe(true);
  });

  it("aceita com máscara e minúsculas", () => {
    expect(cnpjValido("12.abc.345/01de-35")).toBe(true);
  });

  it("recusa dígito trocado, numérico e alfanumérico", () => {
    expect(cnpjValido("11222333000182")).toBe(false);
    expect(cnpjValido("11222333000191")).toBe(false);
    expect(cnpjValido("12ABC34501DE36")).toBe(false);
    expect(cnpjValido("12ABC34501DE45")).toBe(false);
    expect(cnpjValido("12ABD34501DE35")).toBe(false);
  });

  it("recusa sequência repetida e tamanho errado", () => {
    expect(cnpjValido("00000000000000")).toBe(false);
    expect(cnpjValido("11111111111111")).toBe(false);
    expect(cnpjValido("1122233300018")).toBe(false);
  });
});

describe("formatarCnpj", () => {
  it("formata numérico e alfanumérico", () => {
    expect(formatarCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarCnpj("12abc34501de35")).toBe("12.ABC.345/01DE-35");
  });

  it("devolve o texto como veio quando não dá para normalizar", () => {
    expect(formatarCnpj("123")).toBe("123");
  });
});

describe("regimeDoCadastro", () => {
  it("MEI vence o Simples", () => {
    expect(regimeDoCadastro({ simples: true, mei: true })).toBe("mei");
  });

  it("optante do Simples sem MEI", () => {
    expect(regimeDoCadastro({ simples: true, mei: false })).toBe("simples");
  });

  it("não optante é regime regular", () => {
    expect(regimeDoCadastro({ simples: false, mei: false })).toBe("regular");
    expect(regimeDoCadastro({ simples: false, mei: null })).toBe("regular");
  });

  it("sem informação não chuta", () => {
    expect(regimeDoCadastro({ simples: null, mei: null })).toBeNull();
  });
});
