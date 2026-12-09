import { describe, expect, it } from "vitest";
import { recursoDoCaminho, telaDoCaminho } from "./telas";

const ID = "0b0d2a64-7a3e-4c36-9d3e-1d5f6f0a0001";

describe("telaDoCaminho", () => {
  it("reconhece cada tela da área logada", () => {
    expect(telaDoCaminho("/painel")).toBe("painel");
    expect(telaDoCaminho("/resumo")).toBe("resumo");
    expect(telaDoCaminho("/configuracoes/resumo")).toBe("configuracoes-resumo");
    expect(telaDoCaminho("/clientes")).toBe("clientes");
    expect(telaDoCaminho("/clientes/novo")).toBe("cliente-novo");
    expect(telaDoCaminho(`/clientes/${ID}`)).toBe("cliente");
    expect(telaDoCaminho(`/clientes/${ID}/avisar`)).toBe("aviso");
    expect(telaDoCaminho(`/notas/${ID}`)).toBe("nota");
    expect(telaDoCaminho("/pendencias")).toBe("pendencias");
    expect(telaDoCaminho("/importar")).toBe("importar");
    expect(telaDoCaminho("/relatorios")).toBe("relatorios");
    expect(telaDoCaminho("/configuracoes")).toBe("configuracoes");
    expect(telaDoCaminho("/configuracoes/escritorio")).toBe("escritorio");
    expect(telaDoCaminho("/configuracoes/equipe")).toBe("equipe");
    expect(telaDoCaminho("/configuracoes/plano")).toBe("plano");
    expect(telaDoCaminho("/configuracoes/conexoes")).toBe("conexoes");
    expect(telaDoCaminho("/configuracoes/conexoes/email")).toBe("conexoes-email");
    expect(telaDoCaminho("/configuracoes/conexoes/whatsapp")).toBe("conexoes-whatsapp");
    expect(telaDoCaminho("/configuracoes/conexoes/ia")).toBe("conexoes-ia");
    expect(telaDoCaminho("/configuracoes/conexoes/quarentena")).toBe("conexoes-quarentena");
    expect(telaDoCaminho("/configuracoes/conexoes/historico")).toBe("conexoes-historico");
    expect(telaDoCaminho("/caixa-de-ferramentas")).toBe("ferramentas");
  });

  it("a página pública de ferramentas não é tela do manual: quem a abre não está logado", () => {
    expect(telaDoCaminho("/ferramentas")).toBeNull();
  });

  it("fora da área logada ou com id estranho não é tela do manual", () => {
    expect(telaDoCaminho("/entrar")).toBeNull();
    expect(telaDoCaminho("/clientes/abc")).toBeNull();
    expect(telaDoCaminho("/notas/../painel")).toBeNull();
  });
});

describe("recursoDoCaminho", () => {
  it("tira o id do cliente e da nota", () => {
    expect(recursoDoCaminho(`/clientes/${ID}`)).toBe(ID);
    expect(recursoDoCaminho(`/clientes/${ID}/avisar`)).toBe(ID);
    expect(recursoDoCaminho(`/notas/${ID}`)).toBe(ID);
    expect(recursoDoCaminho("/clientes/novo")).toBeNull();
    expect(recursoDoCaminho("/painel")).toBeNull();
  });
});
