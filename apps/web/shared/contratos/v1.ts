/**
 * Contrato congelado da api/v1 da spec 001.
 * O servidor valida a entrada com estes schemas e responde com estes formatos;
 * as telas importam só os tipos. Mudar aqui é mudar o contrato.
 */
import { z } from "zod";
import { ENQUADRAMENTOS } from "@conforma/dominio/enquadramento";

export { ENQUADRAMENTOS };
export const PAPEIS = ["dono", "analista", "leitura"] as const;
export const REGIMES = ["regular", "simples", "mei"] as const;
export const SITUACOES_CLIENTE = ["ativo", "pausado", "arquivado"] as const;
export const ORIGENS_CLIENTE = ["manual", "cnpj", "xml"] as const;
export const CANAIS = ["whatsapp", "email"] as const;
export const DOCUMENTOS_DE_ACEITE = ["termos", "privacidade", "dpa"] as const;

export const papel = z.enum(PAPEIS);
export const regime = z.enum(REGIMES);
export const enquadramento = z.enum(ENQUADRAMENTOS);
export const situacaoCliente = z.enum(SITUACOES_CLIENTE);
export const canal = z.enum(CANAIS);

export type Papel = z.infer<typeof papel>;
export type Regime = z.infer<typeof regime>;
export type Enquadramento = z.infer<typeof enquadramento>;
export type SituacaoCliente = z.infer<typeof situacaoCliente>;
export type Canal = z.infer<typeof canal>;

const email = z
  .email()
  .max(254)
  .transform((texto) => texto.toLowerCase());
const senha = z.string().min(10).max(72);
/** CNPJ chega com ou sem máscara; o servidor normaliza e confere o dígito com @conforma/dominio/cnpj. */
const cnpj = z.string().trim().min(14).max(18);
const telefoneE164 = z.string().regex(/^\+[1-9]\d{7,14}$/);
const corHex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const textoCurto = z.string().trim().min(1).max(200);
const tokenTurnstile = z.string().min(1).max(2048);

/* ---------- Envelope ---------- */

export const CODIGOS_DE_ERRO = [
  "VALIDACAO",
  "SEM_SESSAO",
  "SEM_PERMISSAO",
  "NAO_ENCONTRADO",
  "DUPLICADO",
  "CORPO_GRANDE",
  "REGRA_DE_NEGOCIO",
  "LIMITE",
  "ERRO_INTERNO",
] as const;
export type CodigoDeErro = (typeof CODIGOS_DE_ERRO)[number];

export type Paginacao = {
  total: number;
  pagina: number;
  porPagina: number;
  totalDePaginas: number;
  temMais: boolean;
};
export type RespostaDados<T> = { dados: T };
export type RespostaLista<T> = { dados: T[]; paginacao: Paginacao };
export type RespostaErro = {
  erro: {
    codigo: CodigoDeErro;
    mensagem: string;
    detalhes?: { campo: string; codigo: string }[];
    idRequisicao?: string;
  };
};

/* ---------- Acesso (rotas públicas) ---------- */

export const criarContaEntrada = z.strictObject({
  nome: textoCurto,
  email,
  senha,
  tokenTurnstile,
});
export const entrarEntrada = z.strictObject({ email, senha: z.string().min(1).max(72) });
export const esqueciSenhaEntrada = z.strictObject({ email, tokenTurnstile });
export const novaSenhaEntrada = z.strictObject({ senha });

/* ---------- Escritório, termos, equipe e convites ---------- */

export const aceitesEntrada = z.strictObject({
  documentos: z
    .array(z.strictObject({ documento: z.enum(DOCUMENTOS_DE_ACEITE), versao: textoCurto }))
    .min(1),
});
export const criarEscritorioEntrada = z.strictObject({
  cnpj,
  nome: textoCurto,
  nomeFantasia: textoCurto.optional(),
  nomeExibicao: textoCurto,
  /** Os três documentos são obrigatórios: não existe escritório sem DPA aceito. */
  aceites: aceitesEntrada.shape.documentos.length(3),
});
export const atualizarEscritorioEntrada = z.strictObject({
  nome: textoCurto.optional(),
  nomeFantasia: textoCurto.nullable().optional(),
  corMarca: corHex.nullable().optional(),
  emailContato: email.nullable().optional(),
});
export const convidarEntrada = z.strictObject({ email, papel });
const tokenDoConvite = z.string().min(20).max(200);
export const aceitarConviteEntrada = z.strictObject({ token: tokenDoConvite });
export const consultarConviteEntrada = z.strictObject({ token: tokenDoConvite });
/** Sem e-mail no corpo: a conta nasce com o e-mail do convite, que o link já provou. */
export const criarContaPeloConviteEntrada = z.strictObject({
  token: tokenDoConvite,
  nome: textoCurto,
  senha,
});
export const mudarPapelEntrada = z.strictObject({ papel });

/* ---------- Clientes e contatos ---------- */

export const criarClienteEntrada = z.strictObject({
  cnpj,
  razaoSocial: textoCurto,
  nomeFantasia: textoCurto.optional(),
  /** Quem manda o enquadramento não precisa mandar o regime: o servidor deriva um do outro. */
  regime: regime.optional(),
  enquadramento: enquadramento.optional(),
  uf: z.string().length(2).toUpperCase().optional(),
  municipioIbge: z
    .string()
    .regex(/^\d{7}$/)
    .optional(),
  situacaoCadastral: textoCurto.optional(),
  responsavelId: z.uuid().optional(),
  origem: z.enum(["manual", "cnpj"]),
});
export const atualizarClienteEntrada = z.strictObject({
  razaoSocial: textoCurto.optional(),
  nomeFantasia: textoCurto.nullable().optional(),
  regime: regime.nullable().optional(),
  enquadramento: enquadramento.nullable().optional(),
  uf: z.string().length(2).toUpperCase().nullable().optional(),
  municipioIbge: z
    .string()
    .regex(/^\d{7}$/)
    .nullable()
    .optional(),
  situacaoCadastral: textoCurto.nullable().optional(),
  responsavelId: z.uuid().nullable().optional(),
  situacao: situacaoCliente.optional(),
});
export const listarClientesConsulta = z.strictObject({
  q: z.string().trim().max(100).optional(),
  responsavel: z.uuid().optional(),
  regime: regime.optional(),
  enquadramento: enquadramento.optional(),
  situacao: situacaoCliente.optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(20),
});
export const contatoEntrada = z.strictObject({
  nome: textoCurto,
  cargo: textoCurto.optional(),
  telefone: telefoneE164.optional(),
  email: email.optional(),
  canalPreferido: canal.optional(),
  recebeAvisos: z.boolean().default(true),
});
export const atualizarContatoEntrada = z.strictObject({
  nome: textoCurto.optional(),
  cargo: textoCurto.nullable().optional(),
  telefone: telefoneE164.nullable().optional(),
  email: email.nullable().optional(),
  canalPreferido: canal.nullable().optional(),
  recebeAvisos: z.boolean().optional(),
});

/* ---------- Respostas ---------- */

export type Escritorio = {
  id: string;
  cnpj: string;
  nome: string;
  nomeFantasia: string | null;
  /** URL assinada e temporária do logo no bucket privado `marcas`. */
  logoUrl: string | null;
  corMarca: string | null;
  emailContato: string | null;
};
export type Eu = {
  usuario: { id: string; nome: string; email: string };
  escritorio: Escritorio | null;
  papel: Papel | null;
  /** Documentos que a pessoa ainda precisa aceitar na versão vigente. */
  aceitesPendentes: (typeof DOCUMENTOS_DE_ACEITE)[number][];
};
export type Membro = {
  usuarioId: string;
  nome: string;
  email: string;
  papel: Papel;
  desde: string;
};
export type Convite = {
  id: string;
  email: string;
  papel: Papel;
  expiraEm: string;
  situacao: "pendente" | "aceito" | "cancelado" | "vencido";
};
/**
 * Resposta de convidar e de reenviar. `link` só vem com `CONVITE_COM_LINK=1` (ambiente de teste,
 * sem domínio de e-mail): o dono vê o link uma vez e manda por outro canal.
 */
export type ConviteEnviado = Convite & { link: string | null; emailEnviado: boolean };
export type Equipe = { membros: Membro[]; convites: Convite[] };
/** O que a tela do link do convite mostra antes de a pessoa criar o acesso ou entrar. */
export type ConviteParaCadastro = {
  escritorioNome: string;
  email: string;
  papel: Papel;
  expiraEm: string;
  temConta: boolean;
};
export type Cliente = {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  regime: Regime | null;
  enquadramento: Enquadramento | null;
  uf: string | null;
  municipioIbge: string | null;
  situacaoCadastral: string | null;
  situacao: SituacaoCliente;
  responsavel: { usuarioId: string; nome: string } | null;
  origem: (typeof ORIGENS_CLIENTE)[number];
  criadoEm: string;
  atualizadoEm: string;
};
export type Contato = {
  id: string;
  clienteId: string;
  nome: string;
  cargo: string | null;
  telefone: string | null;
  email: string | null;
  canalPreferido: Canal | null;
  recebeAvisos: boolean;
};
export type DadosCnpj = {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  uf: string | null;
  municipioIbge: string | null;
  situacaoCadastral: string | null;
  regime: Regime | null;
  fonte: string;
  consultadoEm: string;
};
/** `disponivel: false` quando as três fontes falharam: a tela segue no cadastro manual com aviso. */
export type ConsultaCnpj =
  { disponivel: true; empresa: DadosCnpj | null } | { disponivel: false; empresa: null };

/* ---------- Rotas ---------- */

export const ROTAS_V1 = {
  criarConta: "/api/v1/publico/contas", // POST criarContaEntrada → 201 { dados: { confirmarEmail } }; false = já entrou (cookie)
  entrar: "/api/v1/publico/sessoes", // POST entrarEntrada → 200 { dados: Eu } e cookie HTTP-only
  esqueciSenha: "/api/v1/publico/senhas/esqueci", // POST → 202 sempre a mesma resposta
  sessao: "/api/v1/sessao", // DELETE → 204 (sai e revoga o token de renovação)
  novaSenha: "/api/v1/eu/senha", // PATCH novaSenhaEntrada → 204 (depois do link de recuperação)
  eu: "/api/v1/eu", // GET → Eu
  escritorios: "/api/v1/escritorios", // POST criarEscritorioEntrada → 201 Escritorio
  escritorio: "/api/v1/escritorio", // GET → Escritorio · PATCH atualizarEscritorioEntrada → Escritorio
  logo: "/api/v1/escritorio/logo", // PUT multipart (png, jpg, svg; até 1 MB) → Escritorio
  aceites: "/api/v1/termos/aceites", // POST aceitesEntrada → 201
  equipe: "/api/v1/equipe", // GET → Equipe
  membro: (usuarioId: string) => `/api/v1/equipe/${usuarioId}`, // PATCH mudarPapelEntrada · DELETE → 204
  convites: "/api/v1/convites", // POST convidarEntrada → 201 ConviteEnviado
  reenviarConvite: (id: string) => `/api/v1/convites/${id}/reenviar`, // POST → 202 ConviteEnviado
  convite: (id: string) => `/api/v1/convites/${id}`, // DELETE → 204
  aceitarConvite: "/api/v1/convites/aceitar", // POST aceitarConviteEntrada → 200 Eu
  consultarConvite: "/api/v1/publico/convites/consultar", // POST consultarConviteEntrada → 200 ConviteParaCadastro
  criarContaPeloConvite: "/api/v1/publico/convites/conta", // POST criarContaPeloConviteEntrada → 201 Eu e cookie HTTP-only
  clientes: "/api/v1/clientes", // GET listarClientesConsulta → lista de Cliente · POST criarClienteEntrada → 201 Cliente
  cliente: (id: string) => `/api/v1/clientes/${id}`, // GET · PATCH atualizarClienteEntrada · DELETE (só dono) → 204
  contatos: (clienteId: string) => `/api/v1/clientes/${clienteId}/contatos`, // GET → Contato[] · POST contatoEntrada → 201
  contato: (clienteId: string, contatoId: string) =>
    `/api/v1/clientes/${clienteId}/contatos/${contatoId}`, // PATCH atualizarContatoEntrada · DELETE → 204
  cnpj: (cnpj: string) => `/api/v1/cnpj/${cnpj}`, // GET → ConsultaCnpj
  callbackAuth: "/auth/callback", // GET ?code=&tipo=confirmacao|recuperacao → redireciona
} as const;
