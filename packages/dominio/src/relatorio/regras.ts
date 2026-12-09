/** Regras pequenas do relatório: nome do cliente, cor da marca, dado pessoal e texto da causa. */
import { COR_PADRAO_DA_MARCA, type Linguagem } from "./tipos.ts";
import { TEXTOS_LEIGOS } from "./textos-leigos.ts";
import type { CodigoDePendencia } from "../analise/index.ts";

/**
 * MEI e razão social que termina em CPF: o nome é de uma pessoa e não sai do sistema. Empresário
 * individual sem CPF no nome continua com a razão social (risco residual da decisão 6).
 */
export function nomeDoClienteEhDePessoa(c: {
  razaoSocial: string;
  regime: "regular" | "simples" | "mei" | null;
}): boolean {
  const semMascara = c.razaoSocial.replace(/[.\-\s/]/g, "");
  const terminaEmCpf = /\d{11}$/.test(semMascara) && !/\d{14}$/.test(semMascara);
  return c.regime === "mei" || terminaEmCpf;
}

/** No relatório, o cliente cujo nome é de uma pessoa sai só pelo CNPJ. */
export function nomeDoClienteNoRelatorio(c: {
  razaoSocial: string;
  nomeFantasia: string | null;
  regime: "regular" | "simples" | "mei";
  cnpj: string;
}): { nome: string | null; ocultado: boolean } {
  if (nomeDoClienteEhDePessoa(c)) return { nome: null, ocultado: true };
  const nome = c.razaoSocial.trim() || c.nomeFantasia?.trim() || "";
  return nome ? { nome, ocultado: false } : { nome: null, ocultado: true };
}

function canais(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}
function luminancia([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
/** Contraste com o branco: (1 + 0,05) / (L + 0,05). */
export function contrasteComBranco(hex: string): number {
  return 1.05 / (luminancia(canais(hex)) + 0.05);
}

/** Escurece a cor até o contraste de 4,5 para 1 com o branco. Inválida ou nula: o azul padrão. */
export function corLegivel(hex: string | null): string {
  let atual = hex && /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.toUpperCase() : COR_PADRAO_DA_MARCA;
  for (let i = 0; i < 60 && contrasteComBranco(atual) < 4.5; i++) {
    const [r, g, b] = canais(atual).map((v) => Math.floor(v * 0.9));
    atual = `#${[r, g, b].map((v) => v!.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  }
  return atual;
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/;
const TELEFONE =
  /(?<!\d)(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}(?!\d)|(?<!\d)9?\d{4}-\d{4}(?!\d)/;

/** CPF (com ou sem máscara), e-mail e telefone. O CNPJ do cliente não conta como dado pessoal. */
export function recadoComDadoPessoal(texto: string): boolean {
  const semCnpj = texto.replace(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g, " ");
  return EMAIL.test(semCnpj) || CPF.test(semCnpj) || TELEFONE.test(semCnpj);
}

/**
 * Título e orientação da causa. Dono: tabela leiga (código novo cai no texto do catálogo).
 * Fiscal: texto do catálogo com o código entre colchetes no título.
 */
export function textoDaCausa(
  c: { codigo: string; titulo: string; orientacao: string },
  l: Linguagem,
): { titulo: string; comoCorrigir: string } {
  if (l === "fiscal") return { titulo: `[${c.codigo}] ${c.titulo}`, comoCorrigir: c.orientacao };
  const leigo = TEXTOS_LEIGOS[c.codigo as CodigoDePendencia] as
    { titulo: string; comoCorrigir: string } | undefined;
  return leigo ?? { titulo: c.titulo, comoCorrigir: c.orientacao };
}
