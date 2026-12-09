import { describe, expect, it } from "vitest";
import { GLOSSARIO, MANUAL, PASSOS_DO_TOUR, VISAO_GERAL } from "./conteudo";
import { TELAS } from "./tipos";

const textosDe = (): string[] => [
  VISAO_GERAL,
  ...Object.values(MANUAL).flatMap((e) => [
    e.titulo,
    e.paraQueServe,
    ...e.comoUsar,
    ...e.perguntas.flatMap((p) => [p.pergunta, p.resposta]),
  ]),
  ...GLOSSARIO.flatMap((t) => [t.termo, t.explicacao]),
  ...PASSOS_DO_TOUR.flatMap((p) => [p.titulo, p.texto]),
];

describe("manual de uso", () => {
  it("tem uma entrada para cada tela, com a chave certa", () => {
    for (const tela of TELAS) {
      expect(MANUAL[tela], tela).toBeDefined();
      expect(MANUAL[tela].tela).toBe(tela);
    }
    expect(Object.keys(MANUAL).sort()).toEqual([...TELAS].sort());
  });

  it("cada entrada explica para que serve, como usar e responde de 3 a 6 perguntas", () => {
    for (const entrada of Object.values(MANUAL)) {
      expect(entrada.titulo.trim(), entrada.tela).not.toBe("");
      expect(entrada.paraQueServe.length, entrada.tela).toBeGreaterThan(20);
      expect(entrada.comoUsar.length, entrada.tela).toBeGreaterThanOrEqual(2);
      expect(entrada.perguntas.length, entrada.tela).toBeGreaterThanOrEqual(3);
      expect(entrada.perguntas.length, entrada.tela).toBeLessThanOrEqual(6);
      for (const p of entrada.perguntas) {
        expect(p.pergunta.trim().endsWith("?"), p.pergunta).toBe(true);
        expect(p.resposta.length, p.pergunta).toBeGreaterThan(20);
      }
    }
  });

  it("o glossário cobre os termos que aparecem nas telas", () => {
    const termos = GLOSSARIO.map((t) => t.termo.toLowerCase());
    for (const termo of [
      "cbs",
      "ibs",
      "cclasstrib",
      "ncm",
      "nbs",
      "das",
      "simples nacional híbrido",
      "pendência",
      "conformidade",
      "valor em jogo",
      "simulado",
      "quarentena",
      "link de envio",
      "enquadramento",
    ]) {
      expect(
        termos.some((t) => t.includes(termo)),
        termo,
      ).toBe(true);
    }
  });

  it("o tour tem de 4 a 7 passos, e cada link leva a uma tela da área logada", () => {
    expect(PASSOS_DO_TOUR.length).toBeGreaterThanOrEqual(4);
    expect(PASSOS_DO_TOUR.length).toBeLessThanOrEqual(7);
    for (const passo of PASSOS_DO_TOUR) {
      if (passo.href)
        expect(passo.href).toMatch(
          /^\/(painel|clientes|pendencias|importar|relatorios|configuracoes)/,
        );
    }
  });

  it("segue o estilo da casa: sem travessão, sem emoji e sem espaço sobrando", () => {
    for (const texto of textosDe()) {
      expect(texto, texto).not.toMatch(/[—–]/);
      expect(texto, texto).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(texto, texto).toBe(texto.trim());
    }
  });
});
