import type { MotivoQuarentena, OrigemLote } from "../../../web/shared/contratos/v1-entrada.ts";

export type SituacaoDoLote = "aguardando_envio" | "na_fila" | "lendo" | "concluido" | "falhou";

export type LoteParaLer = {
  id: string;
  escritorioId: string;
  origem: OrigemLote;
  situacao: SituacaoDoLote;
  linkEnvioId: string | null;
  /** Arquivo liberado da quarentena por uma pessoa: assinatura e carteira já foram aceitas. */
  liberado: boolean;
};

export type ResumoDoLote = {
  recebidos: number;
  lidas: number;
  duplicadas: number;
  quarentena: number;
  clientesNovos: number;
  recebidas: number;
};

export type AssinaturaDaNota = "valida" | "invalida" | "ausente";

export type NotaParaGravar = {
  escritorioId: string;
  clienteId: string;
  loteId: string;
  chave: string;
  modelo: "nfe" | "nfce" | "nfse";
  numero: string;
  serie: string | null;
  emitidaEm: string;
  /** Primeiro dia do mês, AAAA-MM-01. */
  competencia: string;
  situacao: "lida" | "fora_da_reforma" | "recebida";
  assinatura: AssinaturaDaNota;
  valorTotal: number;
  caminhoXml: string;
  lida: unknown;
  versaoLeitor: string;
  idRequisicao: string;
};

export type ClienteDoXml = {
  cnpj: string;
  razaoSocial: string;
  uf: string | null;
  municipioIbge: string | null;
  simples: boolean | null;
};

export type ItemDeQuarentena = {
  escritorioId: string;
  loteId: string;
  origem: OrigemLote;
  motivo: MotivoQuarentena;
  nomeArquivo: string;
  chave: string | null;
  cnpjEmitente: string | null;
  caminho: string;
};

export type ArquivoDoLote = { caminho: string; tamanho: number };

/** O banco com service_role para a fila `lotes`: cada método diz de que escritório fala. */
export interface RepositorioDeEntrada {
  lote(loteId: string): Promise<LoteParaLer | null>;
  /** Passa o lote para `lendo` e zera o erro. */
  iniciar(loteId: string): Promise<void>;
  /** Uma nova tentativa recria a quarentena do lote do zero. */
  limparQuarentenaAberta(loteId: string): Promise<void>;
  /** Cliente a quem o link de envio pertence. */
  clienteDoLink(linkId: string): Promise<string | null>;
  /** CNPJ para o id do cliente, de todas as situações. */
  carteira(escritorioId: string): Promise<Map<string, string>>;
  cadastrarCliente(
    escritorioId: string,
    dados: ClienteDoXml,
  ): Promise<{ clienteId: string; criado: boolean }>;
  gravarNota(nota: NotaParaGravar): Promise<{ notaId: string; criada: boolean }>;
  registrarCancelamento(escritorioId: string, chave: string): Promise<void>;
  registrarQuarentena(item: ItemDeQuarentena): Promise<void>;
  atualizarProgresso(loteId: string, resumo: ResumoDoLote): Promise<void>;
  concluir(loteId: string, resumo: ResumoDoLote, quando: Date): Promise<void>;
  falhar(loteId: string, motivo: string, resumo: ResumoDoLote, quando: Date): Promise<void>;
  registrarAssinaturas(
    escritorioId: string,
    itens: { notaId: string; assinatura: AssinaturaDaNota }[],
  ): Promise<void>;
}

export type Balde = "entrada" | "xml" | "marcas";

export interface ArmazenamentoDoWorker {
  /** Todos os arquivos sob o prefixo, de qualquer profundidade. */
  listar(balde: Balde, prefixo: string): Promise<ArquivoDoLote[]>;
  /** Em fluxo, para o disco: o ZIP de 100 MB não passa pela memória. */
  baixarParaArquivo(balde: Balde, caminho: string, destino: string): Promise<void>;
  /** Para arquivos pequenos (um XML de até 5 MB). */
  ler(balde: Balde, caminho: string): Promise<Uint8Array>;
  guardar(balde: Balde, caminho: string, conteudo: Uint8Array, tipo: string): Promise<void>;
  remover(balde: Balde, caminhos: string[]): Promise<void>;
}

export type XmlVencido = { notaId: string; escritorioId: string; caminho: string };
export type QuarentenaVencida = { id: string; escritorioId: string; caminho: string };

export type ContatoDoPedido = { contatoId: string };
export type ClienteDoPedido = { clienteId: string; contatos: ContatoDoPedido[] };

/** O banco para as rotinas da entrada (retenção e pedido automático). */
export interface RepositorioDeRotinas {
  xmlsVencidos(limite: number): Promise<XmlVencido[]>;
  marcarXmlsApagados(notaIds: string[]): Promise<void>;
  quarentenasVencidas(limite: number): Promise<QuarentenaVencida[]>;
  apagarQuarentenas(ids: string[]): Promise<void>;

  /** Escritórios com o pedido ligado e `dia_pedido` igual ao dia do mês, com conta que ainda envia. */
  escritoriosDoPedido(diaDoMes: number): Promise<{ escritorioId: string; nome: string }[]>;
  /** Clientes ativos sem nota na competência (AAAA-MM-01), só os que têm contato com e-mail e aviso ligado. */
  clientesSemNota(escritorioId: string, competencia: string): Promise<ClienteDoPedido[]>;
  criarLink(entrada: {
    escritorioId: string;
    clienteId: string;
    tokenHash: string;
    expiraEm: Date;
  }): Promise<void>;
}
