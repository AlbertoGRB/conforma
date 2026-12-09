import type { CaixaDeEntrada } from "@/adapters/caixa-entrada/porta";
import type { MotivoQuarentena, OrigemLote, SituacaoLote } from "@/shared/contratos/v1-entrada";

export type LoteLinha = {
  id: string;
  origem: OrigemLote;
  situacao: SituacaoLote;
  recebidos: number;
  lidas: number;
  duplicadas: number;
  quarentena: number;
  clientesNovos: number;
  recebidas: number;
  erro: string | null;
  criadoEm: string;
  concluidoEm: string | null;
};

export type QuarentenaLinha = {
  id: string;
  loteId: string | null;
  origem: OrigemLote;
  motivo: MotivoQuarentena;
  nomeArquivo: string;
  chave: string | null;
  cnpjEmitente: string | null;
  caminho: string;
  recebidoEm: string;
  resolvidoEm: string | null;
};

export type ConfigLinha = {
  apelido: string;
  emailLigado: boolean;
  retencaoDias: 30 | 60 | 90;
  diaPedido: number;
  pedidoLigado: boolean;
};
export type CamposDaConfig = Partial<Omit<ConfigLinha, "apelido">>;

export type LinkLinha = {
  id: string;
  clienteId: string;
  expiraEm: string;
  revogadoEm: string | null;
  criadoEm: string;
};

/** O que a página pública precisa saber do link, achado pelo hash do token. */
export type LinkPublico = {
  id: string;
  escritorioId: string;
  clienteId: string;
  expiraEm: string;
  revogadoEm: string | null;
  escritorioNome: string;
  logoCaminho: string | null;
};

export type LoteRecebido = {
  loteId: string;
  escritorioId: string;
  origem: "email" | "link";
  linkEnvioId: string | null;
  idRequisicao: string;
  idMensagemHash?: string;
  remetenteMascarado?: string;
};

/** O banco com a sessão da pessoa: o RLS decide o que ela vê e escreve. */
export interface RepositorioDeEntrada {
  abrirLote(escritorioId: string, usuarioId: string): Promise<LoteLinha>;
  listarLotes(
    escritorioId: string,
    pagina: number,
    porPagina: number,
  ): Promise<{ itens: LoteLinha[]; total: number }>;
  obterLote(escritorioId: string, id: string): Promise<LoteLinha | null>;
  motivosDaQuarentena(
    escritorioId: string,
    loteIds: string[],
  ): Promise<Map<string, Partial<Record<MotivoQuarentena, number>>>>;

  /** Só os itens ainda abertos. */
  listarQuarentena(
    escritorioId: string,
    filtros: { motivo?: MotivoQuarentena | undefined; pagina: number; porPagina: number },
  ): Promise<{ itens: QuarentenaLinha[]; total: number }>;
  obterQuarentena(escritorioId: string, id: string): Promise<QuarentenaLinha | null>;
  descartarQuarentena(
    escritorioId: string,
    id: string,
    usuarioId: string,
    quando: Date,
  ): Promise<boolean>;
  /** Devolve o id do lote novo, ou null quando o item não é visível para a pessoa. */
  liberarQuarentena(id: string, novoLoteId: string, idRequisicao: string): Promise<string | null>;

  obterConfig(escritorioId: string): Promise<ConfigLinha | null>;
  atualizarConfig(escritorioId: string, campos: CamposDaConfig): Promise<ConfigLinha | null>;
  trocarApelido(escritorioId: string, base: string | undefined): Promise<string>;
  notasDoMesPeloEmail(escritorioId: string, desde: Date): Promise<number>;

  linksDoCliente(escritorioId: string, clienteId: string): Promise<LinkLinha[]>;
  criarLink(entrada: {
    escritorioId: string;
    clienteId: string;
    tokenHash: string;
    expiraEm: Date;
    criadoPor: string;
  }): Promise<LinkLinha>;
  revogarLink(escritorioId: string, id: string, quando: Date): Promise<boolean>;

  /** Caminho do XML guardado, com o registro na trilha. Nulo quando a nota não é visível. */
  caminhoDoXml(notaId: string): Promise<string | null>;
}

/** O banco com service_role: rota pública, webhook e fila, onde não há sessão da pessoa. */
export interface ServidorDeEntrada {
  enviarLote(loteId: string, escritorioId: string, idRequisicao: string): Promise<boolean>;
  /** Falso quando o Message-ID já tinha entrado; nesse caso nada foi criado. */
  receberLote(lote: LoteRecebido): Promise<boolean>;
  emailJaRecebido(escritorioId: string, idMensagemHash: string): Promise<boolean>;
  escritorioPorApelido(
    apelido: string,
  ): Promise<{ escritorioId: string; emailLigado: boolean } | null>;
  linkPorHash(tokenHash: string): Promise<LinkPublico | null>;
}

/** Storage privado, sempre com service_role. */
export interface ArmazenamentoDeEntrada {
  /** URL de upload de um caminho só. */
  urlDeEnvio(caminho: string): Promise<string>;
  guardar(caminho: string, conteudo: Uint8Array, tipo: string): Promise<void>;
  copiar(de: string, para: string): Promise<void>;
  remover(caminhos: string[]): Promise<void>;
  urlDoXml(caminho: string, segundos: number): Promise<string>;
  urlDoLogo(caminho: string): Promise<string | null>;
}

export type DependenciasDaEntrada = {
  entrada: RepositorioDeEntrada;
  servidor: ServidorDeEntrada;
  armazenamento: ArmazenamentoDeEntrada;
  caixa: CaixaDeEntrada;
  /** Domínio do e-mail de entrada; o endereço é `<apelido>@notas.<domínio>`. */
  dominioDoEmail: () => string;
};
