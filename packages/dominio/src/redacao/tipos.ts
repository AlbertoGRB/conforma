/** Contrato congelado da IA redatora (spec 017): a IA escreve, o motor calcula. */
export type TipoTexto = "aviso_cliente" | "resumo_manha" | "pedido_notas" | "recado_relatorio";
export type Tom = "formal" | "proximo";
export type Marcador = `{${string}}`;

export type ValorMarcador =
  | { tipo: "nome"; valor: string } // cliente, contato, responsável, escritório
  | { tipo: "dinheiro"; valor: string } // Decimal em string
  | { tipo: "contagem"; valor: number }
  | { tipo: "codigo"; valor: string } // NCM, NBS, número da nota, cClassTrib
  | { tipo: "data"; valor: string }; // ISO

/** O que a IA pode ver: dado derivado, nunca dado pessoal nem número. */
export type FatoParaIA = {
  /** Código do catálogo de pendências da 004. */
  codigo: string;
  titulo: string;
  orientacao: string;
  campos: string[];
  marcadores: Marcador[];
  /** Vai como dado delimitado, nunca como instrução. */
  descricaoProduto: string | null;
};

export type PedidoDeTexto = {
  tipo: TipoTexto;
  tom: Tom;
  /** Ex.: {cliente}, {escritorio}. */
  obrigatorios: Marcador[];
  fatos: FatoParaIA[];
};

export type TextoRedigido = {
  texto: string;
  origem: "ia" | "reserva";
  motivo: string | null;
  modelo: string | null;
};

export interface RedatorIA {
  redigir(p: PedidoDeTexto): Promise<{
    texto: string;
    tokens: { entrada: number; saida: number };
    modelo: string;
  }>;
}

export type ResultadoDaGuarda = { ok: true } | { ok: false; motivo: string };

/** Assinaturas congeladas; a implementação fica nesta pasta e sai pelo `index.ts`. */
export type ConferirEntrada = (p: PedidoDeTexto, proibidos: string[]) => ResultadoDaGuarda;
export type ConferirSaida = (
  texto: string,
  permitidos: Marcador[],
  obrigatorios: Marcador[],
) => ResultadoDaGuarda;
export type Preencher = (texto: string, valores: Record<Marcador, ValorMarcador>) => string;
export type TextoDeReserva = (p: PedidoDeTexto) => string;
