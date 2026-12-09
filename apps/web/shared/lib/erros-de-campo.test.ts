import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ErroDeApi } from "./chamar-api";
import { errosDoEnvelope, separarErro, validarComSchema } from "./erros-de-campo";

describe("separarErro", () => {
  it("regra de negócio com detalhe vira mensagem geral, não erro num campo que não existe na tela", () => {
    const suspensa = new ErroDeApi({
      codigo: "REGRA_DE_NEGOCIO",
      mensagem: "A conta está só para leitura.",
      status: 422,
      detalhes: [{ campo: "conta", codigo: "CONTA_SUSPENSA" }],
    });
    const separado = separarErro(suspensa);
    expect(separado.campos).toEqual({});
    expect(separado.geral).toMatch(/A conta está só para leitura/);

    const limite = new ErroDeApi({
      codigo: "REGRA_DE_NEGOCIO",
      mensagem: "O plano não comporta mais CNPJs.",
      status: 422,
      detalhes: [{ campo: "cnpjs", codigo: "LIMITE_DO_PLANO" }],
    });
    expect(separarErro(limite)).toEqual({
      campos: {},
      geral: "O plano não comporta mais CNPJs.",
    });
  });
});

describe("errosDoEnvelope", () => {
  it("diz no cadastro que o e-mail já tem conta e que a senha está fraca", () => {
    const erro = new ErroDeApi({
      codigo: "VALIDACAO",
      mensagem: "Confira os campos.",
      status: 400,
      detalhes: [
        { campo: "email", codigo: "ja_existe" },
        { campo: "senha", codigo: "senha_fraca" },
      ],
    });
    expect(errosDoEnvelope(erro)).toEqual({
      email: "Esse e-mail já tem conta. Use o Entrar.",
      senha: "Senha fraca. Misture letras, números e símbolos.",
    });
  });

  it("põe cada detalhe no campo, em português", () => {
    const erro = new ErroDeApi({
      codigo: "VALIDACAO",
      mensagem: "Confira os campos.",
      status: 400,
      detalhes: [
        { campo: "email", codigo: "invalid_format" },
        { campo: "senha", codigo: "too_small" },
      ],
    });
    expect(errosDoEnvelope(erro)).toEqual({
      email: "Esse e-mail não parece certo.",
      senha: "Esse valor é curto demais.",
    });
  });

  it("usa um texto genérico para código desconhecido", () => {
    const erro = new ErroDeApi({
      codigo: "VALIDACAO",
      mensagem: "x",
      status: 400,
      detalhes: [{ campo: "nome", codigo: "codigo_novo" }],
    });
    expect(errosDoEnvelope(erro)).toEqual({ nome: "Confira este campo." });
  });

  it("DUPLICADO sem detalhe cai no campo informado", () => {
    const erro = new ErroDeApi({ codigo: "DUPLICADO", mensagem: "Já existe.", status: 409 });
    expect(errosDoEnvelope(erro, { duplicado: "cnpj" })).toEqual({
      cnpj: "Este CNPJ já está na carteira.",
    });
  });

  it("devolve vazio quando não há erro de campo", () => {
    const erro = new ErroDeApi({ codigo: "LIMITE", mensagem: "x", status: 429 });
    expect(errosDoEnvelope(erro)).toEqual({});
  });
});

describe("validarComSchema", () => {
  const esquema = z.strictObject({ email: z.email(), senha: z.string().min(10) });

  it("devolve os dados quando passa", () => {
    const r = validarComSchema(esquema, { email: "a@b.test", senha: "1234567890" });
    expect(r).toEqual({ ok: true, dados: { email: "a@b.test", senha: "1234567890" } });
  });

  it("devolve um erro por campo, em português", () => {
    const r = validarComSchema(esquema, { email: "x", senha: "123" });
    expect(r).toEqual({
      ok: false,
      erros: { email: "Esse e-mail não parece certo.", senha: "Esse valor é curto demais." },
    });
  });
});
