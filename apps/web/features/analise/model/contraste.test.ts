import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  fileURLToPath(new URL("../../../app/globals.css", import.meta.url)),
  "utf8",
);

function token(nome: string): string {
  const achado = new RegExp(`--color-${nome}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!achado) throw new Error(`token ${nome} não existe`);
  return achado[1]!;
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

describe("contraste dos tokens usados pelas telas", () => {
  const textos: [string, string][] = [
    ["erro", "erro-fundo"],
    ["atencao", "atencao-fundo"],
    ["info", "info-fundo"],
    ["sucesso", "sucesso-fundo"],
    ["texto", "superficie"],
    ["texto-suave", "superficie"],
    ["texto-fraco", "superficie"],
    ["texto-fraco", "fundo"],
    ["primaria", "superficie"],
    ["texto-suave", "fundo"],
  ];
  it.each(textos)("texto %s sobre %s tem pelo menos 4,5", (frente, fundo) => {
    expect(contraste(token(frente), token(fundo))).toBeGreaterThanOrEqual(4.5);
  });

  it("a cor das barras (primária) sobre branco passa de 3; o azul do protótipo não passava", () => {
    expect(contraste(token("primaria"), token("superficie"))).toBeGreaterThanOrEqual(3);
    expect(contraste("#9DBFC6", "#ffffff")).toBeLessThan(3);
  });
});
