import { describe, expect, it } from "vitest";
import { preencher } from "../redacao/index.ts";
import { conferirExplicacao, melhorResposta, reduzirParaIA } from "./index.ts";

const NOMES = ["Padaria Exemplo Ltda", "Marina Alves"];

describe("reduzirParaIA", () => {
  it("troca nome conhecido e número por marcador, e o preenchimento devolve o original", () => {
    const r = reduzirParaIA(
      ["Cliente Padaria Exemplo Ltda, 12 notas conferidas, conformidade de 83,3%."],
      NOMES,
    );
    expect(r.textos[0]).toBe(
      "Cliente {nome_1}, {numero_1} notas conferidas, conformidade de {numero_2}%.",
    );
    expect(preencher(r.textos[0]!, r.valores)).toBe(
      "Cliente Padaria Exemplo Ltda, 12 notas conferidas, conformidade de 83,3%.",
    );
  });

  it("o mesmo nome e o mesmo número reaproveitam o marcador, também entre textos", () => {
    const r = reduzirParaIA(
      ["Padaria Exemplo Ltda tem 3 causas", "3 causas da padaria exemplo ltda"],
      NOMES,
    );
    expect(r.textos).toEqual(["{nome_1} tem {numero_1} causas", "{numero_1} causas da {nome_1}"]);
  });

  it("valor em reais vira um marcador só, com separador de milhar e centavos", () => {
    const r = reduzirParaIA(["Valor em jogo: R$ 1.234,56"], []);
    expect(r.textos[0]).toBe("Valor em jogo: R$ {numero_1}");
    expect(r.valores["{numero_1}"]).toEqual({ tipo: "codigo", valor: "1.234,56" });
  });

  it("CPF, CNPJ, e-mail e telefone saem de vez, sem marcador para voltar", () => {
    const r = reduzirParaIA(
      [
        "CNPJ 11.222.333/0001-81 e 12ABC34501DE35",
        "CPF 123.456.789-09, telefone (11) 98765-4321, e-mail fulano@exemplo.com.br",
      ],
      [],
    );
    expect(r.textos.join(" ")).not.toMatch(/\d{3}|@|ABC/);
    expect(r.textos[0]).toBe("CNPJ [dado removido] e [dado removido]");
    expect(r.removidos).toBe(5);
    expect(Object.keys(r.valores)).toEqual([]);
  });

  it("chave de acesso de 44 dígitos também sai", () => {
    const r = reduzirParaIA(["Chave 35241111222333000181550010000182011000182010"], []);
    expect(r.textos[0]).toBe("Chave [dado removido]");
  });

  it("chaves e colchetes que vieram do dado não viram marcador falso", () => {
    const r = reduzirParaIA(["Produto {cliente} [x]"], []);
    expect(r.textos[0]).toBe("Produto (cliente) (x)");
  });
});

describe("conferirExplicacao", () => {
  const permitidos = ["{nome_1}", "{numero_1}"] as const;
  const confiavel = "A CBS entra em 2027. O link vale por 7 dias.";

  it("aceita texto com marcadores conhecidos e número que está no manual", () => {
    expect(
      conferirExplicacao(
        "Em 2027 o {nome_1} terá {numero_1} notas na regra nova.",
        [...permitidos],
        confiavel,
        NOMES,
      ),
    ).toEqual({ ok: true });
  });

  it("recusa número que não veio do manual nem da tela", () => {
    expect(conferirExplicacao("Faltam 12 notas.", [...permitidos], confiavel, NOMES)).toEqual({
      ok: false,
      motivo: "numero_desconhecido",
    });
    expect(conferirExplicacao("O imposto é R$ 50,00.", [...permitidos], confiavel, NOMES)).toEqual({
      ok: false,
      motivo: "numero_desconhecido",
    });
  });

  it("recusa marcador inventado e chave solta", () => {
    expect(conferirExplicacao("Veja {valor_9}.", [...permitidos], confiavel, NOMES)).toEqual({
      ok: false,
      motivo: "marcador_desconhecido",
    });
    expect(conferirExplicacao("Veja {nome_1.", [...permitidos], confiavel, NOMES)).toEqual({
      ok: false,
      motivo: "marcador_malformado",
    });
  });

  it("recusa nome conhecido escrito por extenso, e-mail, link e texto vazio ou longo", () => {
    expect(conferirExplicacao("A Marina Alves cuida disso.", [], confiavel, NOMES).ok).toBe(false);
    expect(conferirExplicacao("Escreva para a@b.com.br.", [], confiavel, NOMES).ok).toBe(false);
    expect(conferirExplicacao("Veja https://exemplo.com", [], confiavel, NOMES).ok).toBe(false);
    expect(conferirExplicacao("   ", [], confiavel, NOMES).ok).toBe(false);
    expect(conferirExplicacao("a".repeat(2001), [], confiavel, NOMES).ok).toBe(false);
  });
});

describe("melhorResposta", () => {
  const prontas = [
    { pergunta: "O que significa Bloqueia?", resposta: "Bloqueia é a pendência mais grave." },
    { pergunta: "Como peço as notas ao cliente?", resposta: "Use o link de envio." },
  ];

  it("acha a pergunta pronta mais parecida, sem ligar para acento e caixa", () => {
    expect(melhorResposta("como eu PEÇO notas pro cliente", prontas)?.resposta).toBe(
      "Use o link de envio.",
    );
    expect(melhorResposta("o que quer dizer bloqueia", prontas)?.resposta).toBe(
      "Bloqueia é a pendência mais grave.",
    );
  });

  it("sem palavra em comum, não inventa resposta", () => {
    expect(melhorResposta("qual a previsão do tempo", prontas)).toBeNull();
  });
});
