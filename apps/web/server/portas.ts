import type { DadosCnpj } from "@conforma/dominio/cnpj";
import type { Enquadramento } from "@conforma/dominio/enquadramento";
import type { SituacaoConta } from "@conforma/dominio/plano";
import type { Papel } from "@/shared/contratos/v1";

export type Contexto = { usuarioId: string; escritorioId: string; papel: Papel };
export type ContextoSemEscritorio = {
  usuarioId: string;
  escritorioId: string | null;
  papel: Papel | null;
};
export type UsuarioAtual = { id: string; email: string; nome: string };
export type Documento = "termos" | "privacidade" | "dpa";

/* ---------- Sessão e acesso ---------- */

export interface PortaSessao {
  usuarioAtual(): Promise<UsuarioAtual | null>;
  escritorioDoUsuario(usuarioId: string): Promise<{ escritorioId: string; papel: Papel } | null>;
}

export interface PortaAutenticacao {
  /**
   * "ok": o e-mail de confirmação saiu. "entrou": o login aceitou a conta sem confirmação (só no
   * ambiente de teste) e a sessão já está no cookie. "ja_existe" só aparece nesse modo: com a
   * confirmação ligada, o Auth não revela se o e-mail já tem conta.
   */
  criarConta(
    entrada: { nome: string; email: string; senha: string },
    redirecionarPara: string,
  ): Promise<"ok" | "entrou" | "ja_existe" | "senha_fraca">;
  /** Conta que já nasce confirmada: só para quem chegou pelo link do convite, que prova o e-mail. */
  criarContaConfirmada(entrada: {
    nome: string;
    email: string;
    senha: string;
  }): Promise<{ id: string } | "ja_existe" | "senha_fraca">;
  /** Desfaz a conta criada quando o aceite do convite falha logo em seguida. */
  apagarConta(id: string): Promise<void>;
  entrar(email: string, senha: string): Promise<UsuarioAtual | null>;
  sair(): Promise<void>;
  pedirRecuperacao(email: string, redirecionarPara: string): Promise<void>;
  trocarSenha(senha: string): Promise<void>;
  trocarCodigoPorSessao(code: string): Promise<boolean>;
}

/* ---------- Limite, Turnstile e e-mail ---------- */

export type { ConsumirLimite, ResultadoLimite } from "@conforma/ia/portas";
import type { ConsumirLimite } from "@conforma/ia/portas";

export type ConviteParaEnviar = {
  para: string;
  escritorioNome: string;
  papel: Papel;
  link: string;
  expiraEm: Date;
};
export interface EnviadorEmail {
  enviarConvite(convite: ConviteParaEnviar): Promise<void>;
}

export type ResultadoConsultaCnpj =
  | { situacao: "achou"; dados: DadosCnpj }
  | { situacao: "nao_achou" }
  | { situacao: "indisponivel" };
export interface PortaCnpj {
  consultar(cnpj: string): Promise<ResultadoConsultaCnpj>;
}

/* ---------- Repositórios (o banco, sempre com a sessão da pessoa) ---------- */

export type EscritorioLinha = {
  id: string;
  cnpj: string;
  nome: string;
  nomeFantasia: string | null;
  logoCaminho: string | null;
  corMarca: string | null;
  emailContato: string | null;
};
export type CamposDoEscritorio = Partial<{
  nome: string;
  nomeFantasia: string | null;
  corMarca: string | null;
  emailContato: string | null;
  logoCaminho: string | null;
}>;
export type AceiteLinha = { documento: Documento; versao: string };

export interface RepositorioEscritorios {
  obter(id: string): Promise<EscritorioLinha | null>;
  criar(entrada: { cnpj: string; nome: string; nomeExibicao: string }): Promise<string>;
  atualizar(id: string, campos: CamposDoEscritorio): Promise<EscritorioLinha | null>;
  gravarLogo(
    escritorioId: string,
    extensao: string,
    tipo: string,
    bytes: Uint8Array,
  ): Promise<string>;
  urlAssinadaDoLogo(caminho: string): Promise<string | null>;
  /** Aceites gravados por quem tem hoje o papel de dono: o aceite é do escritório, não da pessoa. */
  aceitesDoEscritorio(escritorioId: string): Promise<AceiteLinha[]>;
  registrarAceites(escritorioId: string, usuarioId: string, itens: AceiteLinha[]): Promise<void>;
}

export type MembroLinha = {
  usuarioId: string;
  nome: string;
  email: string;
  papel: Papel;
  desde: string;
};
export type ConviteLinha = {
  id: string;
  email: string;
  papel: Papel;
  expiraEm: string;
  aceitoEm: string | null;
  canceladoEm: string | null;
};

export interface RepositorioEquipe {
  membros(escritorioId: string): Promise<MembroLinha[]>;
  mudarPapel(escritorioId: string, usuarioId: string, papel: Papel): Promise<boolean>;
  remover(escritorioId: string, usuarioId: string): Promise<boolean>;
  convites(escritorioId: string): Promise<ConviteLinha[]>;
  convite(escritorioId: string, id: string): Promise<ConviteLinha | null>;
  criarConvite(entrada: {
    escritorioId: string;
    email: string;
    papel: Papel;
    tokenHash: string;
    expiraEm: Date;
    criadoPor: string;
  }): Promise<ConviteLinha>;
  trocarTokenDoConvite(id: string, tokenHash: string, expiraEm: Date): Promise<boolean>;
  cancelarConvite(id: string, quando: Date): Promise<boolean>;
  /** Devolve o id do escritório, ou null quando o banco recusa (vencido, cancelado, outro e-mail). */
  aceitarConvite(token: string): Promise<string | null>;
  /** O convite aberto daquele token; null quando vencido, usado, cancelado ou o token não existe. */
  conviteParaCadastro(token: string): Promise<ConviteParaCadastroLinha | null>;
  /** Aceite pela conta que o servidor acabou de criar com o e-mail do convite. */
  aceitarConviteDaContaNova(token: string, usuarioId: string): Promise<string | null>;
}

export type ConviteParaCadastroLinha = {
  escritorioNome: string;
  email: string;
  papel: Papel;
  expiraEm: string;
  temConta: boolean;
};

export type ClienteLinha = {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  regime: "regular" | "simples" | "mei" | null;
  enquadramento: Enquadramento | null;
  uf: string | null;
  municipioIbge: string | null;
  situacaoCadastral: string | null;
  situacao: "ativo" | "pausado" | "arquivado";
  responsavelId: string | null;
  origem: "manual" | "cnpj" | "xml";
  criadoEm: string;
  atualizadoEm: string;
};
export type NovoCliente = Omit<ClienteLinha, "id" | "criadoEm" | "atualizadoEm" | "situacao">;
export type CamposDoCliente = Partial<
  Omit<ClienteLinha, "id" | "cnpj" | "origem" | "criadoEm" | "atualizadoEm">
>;
export type FiltrosDeClientes = {
  q?: string | undefined;
  responsavel?: string | undefined;
  regime?: ClienteLinha["regime"] | undefined;
  enquadramento?: Enquadramento | undefined;
  situacao?: ClienteLinha["situacao"] | undefined;
  pagina: number;
  porPagina: number;
};

export interface RepositorioClientes {
  listar(
    escritorioId: string,
    filtros: FiltrosDeClientes,
  ): Promise<{ itens: ClienteLinha[]; total: number }>;
  obter(escritorioId: string, id: string): Promise<ClienteLinha | null>;
  criar(escritorioId: string, dados: NovoCliente): Promise<ClienteLinha>;
  atualizar(
    escritorioId: string,
    id: string,
    campos: CamposDoCliente,
  ): Promise<ClienteLinha | null>;
  excluir(escritorioId: string, id: string): Promise<boolean>;
  nomesDosMembros(escritorioId: string, ids: string[]): Promise<Map<string, string>>;
}

export type ContatoLinha = {
  id: string;
  clienteId: string;
  nome: string;
  cargo: string | null;
  telefone: string | null;
  email: string | null;
  canalPreferido: "whatsapp" | "email" | null;
  recebeAvisos: boolean;
};
export type NovoContato = Omit<ContatoLinha, "id" | "clienteId">;
export type CamposDoContato = Partial<NovoContato>;

export interface RepositorioContatos {
  listar(escritorioId: string, clienteId: string): Promise<ContatoLinha[]>;
  criar(escritorioId: string, clienteId: string, dados: NovoContato): Promise<ContatoLinha>;
  atualizar(
    escritorioId: string,
    clienteId: string,
    id: string,
    campos: CamposDoContato,
  ): Promise<ContatoLinha | null>;
  excluir(escritorioId: string, clienteId: string, id: string): Promise<boolean>;
}

/* ---------- Conta e limites do plano (008) ---------- */

export interface PortaConta {
  /** A situação da conta agora, pelas datas. Quem barra a escrita e os fluxos sem sessão consultam aqui. */
  situacao(escritorioId: string): Promise<SituacaoConta>;
  /** Cabe mais um CNPJ ativo ou mais uma pessoa (membro ou convite aberto) no plano? */
  cabeNoPlano(escritorioId: string, o: "cnpj" | "pessoa"): Promise<boolean>;
}

/* ---------- Tudo junto ---------- */

export type Dependencias = {
  sessao: PortaSessao;
  autenticacao: PortaAutenticacao;
  escritorios: RepositorioEscritorios;
  equipe: RepositorioEquipe;
  clientes: RepositorioClientes;
  contatos: RepositorioContatos;
  conta: PortaConta;
  cnpj: PortaCnpj;
  email: EnviadorEmail;
  consumirLimite: ConsumirLimite;
  turnstile: (token: string, ip: string) => Promise<boolean>;
  urlPublica: () => string;
  /** `CONVITE_COM_LINK=1`: o dono vê o link do convite para copiar (ambiente de teste). */
  conviteComLink: () => boolean;
  agora: () => Date;
  novoToken: () => string;
  registrarLog: (linha: string) => void;
};
