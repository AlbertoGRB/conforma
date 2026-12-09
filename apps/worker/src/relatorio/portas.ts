import type { Composicao, DadosDoRelatorio } from "@conforma/dominio/relatorio";

export type Marca = {
  corHex: string;
  logo: { bytes: Uint8Array; tipo: "png" | "jpg" } | null;
  nome: string;
};

export interface GeradorDePdf {
  /** `logoOmitido` vale quando a biblioteca não aceitou a imagem e o PDF saiu com as iniciais. */
  gerar(
    c: Composicao,
    marca: Marca,
  ): Promise<{ bytes: Uint8Array; paginas: number; logoOmitido: boolean }>;
}

export type ContextoDoRelatorio = {
  situacao: "rascunho" | "na_fila" | "gerando" | "pronto" | "falhou";
  escritorioId: string;
  clienteId: string;
  dados: unknown;
  podeEscrever: boolean;
};

export const MOTIVOS_DE_FALHA = [
  "conta_sem_acesso",
  "erro_ao_montar",
  "pdf_grande_demais",
  "armazenamento",
  "tempo_esgotado",
] as const;
export type MotivoDeFalha = (typeof MOTIVOS_DE_FALHA)[number];

export interface RepositorioDoRelatorio {
  contexto(id: string): Promise<ContextoDoRelatorio | null>;
  iniciar(id: string): Promise<boolean>;
  concluir(
    id: string,
    pdf: { caminho: string; tamanho: number; paginas: number; duracaoMs: number },
    dados: DadosDoRelatorio,
  ): Promise<boolean>;
  falhar(id: string, motivo: MotivoDeFalha): Promise<void>;
  limpar(limite: number): Promise<{ relatorioId: string; caminho: string }[]>;
  marcarApagados(ids: string[]): Promise<void>;
  /** Caminhos de PDF no bucket que nenhuma linha aponta e que têm mais de 1 dia. */
  orfaos(limite: number): Promise<string[]>;
}

export interface ArmazenamentoDoRelatorio {
  /** Nulo quando o logo não existe ou não pôde ser lido. */
  lerLogo(caminho: string): Promise<Uint8Array | null>;
  /** `upsert`: repetir a gravação no mesmo caminho é inofensivo. Falha de rede lança. */
  gravar(caminho: string, bytes: Uint8Array): Promise<void>;
  apagar(caminhos: string[]): Promise<void>;
}
