export type Bloco =
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "subtitulo"; texto: string }
  | { tipo: "lista"; itens: string[] }
  | { tipo: "tabela"; legenda: string; colunas: string[]; linhas: string[][] };

export type Secao = {
  id: string;
  titulo: string;
  blocos: Bloco[];
};

export type DocumentoLegal = {
  slug: "termos" | "privacidade" | "dpa";
  titulo: string;
  resumo: string;
  secoes: Secao[];
};

export const p = (texto: string): Bloco => ({ tipo: "paragrafo", texto });
export const h3 = (texto: string): Bloco => ({ tipo: "subtitulo", texto });
export const lista = (...itens: string[]): Bloco => ({ tipo: "lista", itens });
export const tabela = (legenda: string, colunas: string[], ...linhas: string[][]): Bloco => ({
  tipo: "tabela",
  legenda,
  colunas,
  linhas,
});
