import { describe, expect, it } from "vitest";
import { montarEmailDeConvite } from "./convite";

const base = {
  para: "analista@exemplo.test",
  escritorioNome: "Contábil Aurora",
  papel: "analista" as const,
  link: "https://conforma.test/convite?token=abc",
  expiraEm: new Date("2026-12-01T15:00:00.000Z"),
};

describe("e-mail de convite", () => {
  it("sai em português, com o link e a validade", () => {
    const { assunto, texto } = montarEmailDeConvite(base);
    expect(assunto).toBe("Convite para entrar em Contábil Aurora no Conforma");
    expect(texto).toContain("convidou você para a equipe no Conforma, com o papel de analista");
    expect(texto).toContain(base.link);
    expect(texto).toContain("1 de dezembro de 2026");
  });

  it("diz que o link cria o acesso de quem ainda não tem conta e vale uma vez só", () => {
    const { texto, html } = montarEmailDeConvite(base);
    for (const corpo of [texto, html]) {
      expect(corpo).toContain("Se ainda não tem conta no Conforma, você cria o seu acesso por ele");
      expect(corpo).toContain("só pode ser usado uma vez");
    }
  });

  it("escapa o nome do escritório no HTML", () => {
    const { html } = montarEmailDeConvite({ ...base, escritorioNome: '<img src=x onerror="a">' });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});
