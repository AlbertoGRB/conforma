/**
 * Contrato congelado da api/v1 da entrada de notas (spec 003). O `v1.ts` da 001 não muda.
 * O servidor valida a entrada com estes schemas e responde com estes formatos; as telas importam só os tipos.
 */
import { z } from "zod";

export const ORIGENS_LOTE = ["upload", "email", "link"] as const;
export const SITUACOES_LOTE = [
  "aguardando_envio",
  "na_fila",
  "lendo",
  "concluido",
  "falhou",
] as const;
export const MOTIVOS_QUARENTENA = [
  "assinatura_invalida",
  "assinatura_ausente",
  "cnpj_fora_da_carteira",
  "cnpj_de_outro_cliente",
  "nao_e_nota",
  "fora_do_leiaute",
  "arquivo_grande",
] as const;
/** Só estes motivos podem ser liberados; os outros só se descartam. */
export const MOTIVOS_LIBERAVEIS = [
  "assinatura_invalida",
  "assinatura_ausente",
  "cnpj_fora_da_carteira",
  "cnpj_de_outro_cliente",
] as const satisfies readonly (typeof MOTIVOS_QUARENTENA)[number][];
export const TIPOS_DE_ARQUIVO = ["application/zip", "text/xml", "application/xml"] as const;
export const RETENCOES_EM_DIAS = [30, 60, 90] as const;
export const VALIDADES_DO_LINK_EM_DIAS = [5, 10, 30] as const;

export const TAMANHO_MAXIMO_DO_LOTE = 100 * 1024 * 1024;
export const ARQUIVOS_POR_LOTE = 500;
export const TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK = 20 * 1024 * 1024;

/** Cabeçalhos do webhook do e-mail de entrada: HMAC-SHA256 do corpo cru e carimbo em segundos. */
export const CABECALHO_ASSINATURA_EMAIL = "x-conforma-assinatura"; // "sha256=<hex>"
export const CABECALHO_CARIMBO_EMAIL = "x-conforma-carimbo"; // segundos Unix, ±5 min

export type OrigemLote = (typeof ORIGENS_LOTE)[number];
export type SituacaoLote = (typeof SITUACOES_LOTE)[number];
export type MotivoQuarentena = (typeof MOTIVOS_QUARENTENA)[number];

const pagina = z.coerce.number().int().min(1).default(1);
const porPagina = z.coerce.number().int().min(1).max(100).default(20);
/** 32 bytes em base64url. */
export const tokenDoLink = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/* ---------- Entradas ---------- */

export const criarLoteEntrada = z
  .strictObject({
    arquivos: z
      .array(
        z.strictObject({
          nome: z.string().trim().min(1).max(255),
          tipo: z.enum(TIPOS_DE_ARQUIVO),
          tamanho: z.number().int().min(1).max(TAMANHO_MAXIMO_DO_LOTE),
        }),
      )
      .min(1)
      .max(ARQUIVOS_POR_LOTE),
  })
  .refine((e) => e.arquivos.reduce((soma, a) => soma + a.tamanho, 0) <= TAMANHO_MAXIMO_DO_LOTE, {
    path: ["arquivos"],
    message: "tamanho_total",
  });
export const listarLotesConsulta = z.strictObject({ pagina, porPagina });
export const listarQuarentenaConsulta = z.strictObject({
  motivo: z.enum(MOTIVOS_QUARENTENA).optional(),
  pagina,
  porPagina,
});
export const atualizarEntradaEntrada = z
  .strictObject({
    emailLigado: z.boolean().optional(),
    retencaoDias: z.union(RETENCOES_EM_DIAS.map((d) => z.literal(d))).optional(),
    diaPedido: z.number().int().min(1).max(28).optional(),
    pedidoLigado: z.boolean().optional(),
  })
  .refine((e) => Object.keys(e).length > 0, { message: "vazio" });
/** O servidor junta 8 caracteres aleatórios ao apelido-base; sem base, usa o nome do escritório. */
export const trocarApelidoEntrada = z.strictObject({
  base: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{2,40}$/)
    .optional(),
});
export const criarLinkEnvioEntrada = z.strictObject({
  validadeDias: z.union(VALIDADES_DO_LINK_EM_DIAS.map((d) => z.literal(d))),
});
/**
 * O multipart da página pública só leva arquivos, no campo `arquivos`. O token do Turnstile vai no
 * cabeçalho `X-Turnstile`, conferido antes de o servidor ler o corpo.
 */
export const enviarPeloLinkCampos = z.strictObject({});

/* ---------- Respostas ---------- */

export type Lote = {
  id: string;
  origem: OrigemLote;
  situacao: SituacaoLote;
  recebidos: number;
  lidas: number;
  duplicadas: number;
  quarentena: number;
  /** Quantos de cada motivo foram para a quarentena neste lote ("não é nota", "fora do leiaute"...). */
  quarentenaPorMotivo: Partial<Record<MotivoQuarentena, number>>;
  clientesNovos: number;
  /** Notas em que o CNPJ da carteira só aparece como destinatário (guardadas para a 011). */
  recebidas: number;
  erro: string | null;
  criadoEm: string;
  concluidoEm: string | null;
};
export type EnvioDoArquivo = { nome: string; url: string; expiraEm: string };
export type LoteCriado = { lote: Lote; envios: EnvioDoArquivo[]; tamanhoMaximo: number };

export type ItemQuarentena = {
  id: string;
  loteId: string | null;
  origem: OrigemLote;
  motivo: MotivoQuarentena;
  nomeArquivo: string;
  /** "…" mais os 6 últimos dígitos. */
  chaveMascarada: string | null;
  cnpjEmitente: string | null;
  recebidoEm: string;
};
export type ResultadoDaLiberacao = { notaId: string | null; clienteCriado: boolean };

export type ConfigEntrada = {
  /** `<apelido>@notas.<dominio>` */
  endereco: string;
  apelido: string;
  emailLigado: boolean;
  retencaoDias: (typeof RETENCOES_EM_DIAS)[number];
  diaPedido: number;
  pedidoLigado: boolean;
  /** Notas que chegaram pelo e-mail no mês corrente. */
  notasDoMesPeloEmail: number;
};

export type LinkEnvio = {
  id: string;
  clienteId: string;
  situacao: "ativo" | "vencido" | "revogado";
  expiraEm: string;
  criadoEm: string;
};
/** A url com o token aparece só na criação. */
export type LinkEnvioCriado = { link: LinkEnvio; url: string };
export type XmlDaNota = { url: string; expiraEm: string };

export type PaginaDeEnvio = {
  escritorio: { nome: string; logoUrl: string | null };
  validoAte: string;
};
export type EnvioRecebido = { recebidos: number };

/* ---------- Rotas ---------- */

export const ROTAS_V1_ENTRADA = {
  lotes: "/api/v1/lotes", // GET listarLotesConsulta → lista de Lote · POST criarLoteEntrada → 201 LoteCriado
  lote: (id: string) => `/api/v1/lotes/${id}`, // GET → Lote
  loteEnviado: (id: string) => `/api/v1/lotes/${id}/enviado`, // POST → 202 Lote
  quarentena: "/api/v1/quarentena", // GET listarQuarentenaConsulta → lista de ItemQuarentena
  liberar: (id: string) => `/api/v1/quarentena/${id}/liberar`, // POST → 200 ResultadoDaLiberacao
  descartar: (id: string) => `/api/v1/quarentena/${id}/descartar`, // POST → 204
  entrada: "/api/v1/entrada", // GET → ConfigEntrada · PATCH atualizarEntradaEntrada (dono) → ConfigEntrada
  apelido: "/api/v1/entrada/apelido", // POST trocarApelidoEntrada (dono) → ConfigEntrada
  linksDoCliente: (clienteId: string) => `/api/v1/clientes/${clienteId}/links-envio`, // GET → LinkEnvio[] · POST criarLinkEnvioEntrada → 201 LinkEnvioCriado
  linkEnvio: (id: string) => `/api/v1/links-envio/${id}`, // DELETE → 204
  xmlDaNota: (id: string) => `/api/v1/notas/${id}/xml`, // GET → XmlDaNota (URL de 60 s, registrada na trilha)
  envioPublico: (token: string) => `/api/v1/publico/envios/${token}`, // GET → PaginaDeEnvio · POST multipart → 202 EnvioRecebido
  webhookEmail: "/api/v1/webhooks/email", // POST, assinado → 200
  paginaDeEnvio: (token: string) => `/enviar/${token}`, // página pública
} as const;
