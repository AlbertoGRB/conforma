/** Contrato congelado da api/v1 do WhatsApp de avisos e do histórico de envios (spec 016). */
import { z } from "zod";

export const SITUACOES_WHATSAPP = ["desconectado", "aguardando_qr", "conectado", "caiu"] as const;
export const CANAIS_MENSAGEM = ["whatsapp", "email"] as const;
export const TIPOS_MENSAGEM = [
  "aviso_cliente",
  "resumo_manha",
  "pedido_notas",
  "alerta",
  "teste",
] as const;
export const SITUACOES_MENSAGEM = [
  "na_fila",
  "enviada",
  "entregue",
  "lida",
  "falhou",
  "caiu_para_email",
  "descartada",
] as const;
export const TETO_DIARIO_MAXIMO = 150;
export const TESTES_POR_DIA = 3;

/** Segredo por instância que a Evolution manda no webhook, conferido em tempo constante. */
export const CABECALHO_TOKEN_WHATSAPP = "x-conforma-token";

export type SituacaoWhatsapp = (typeof SITUACOES_WHATSAPP)[number];
export type CanalMensagem = (typeof CANAIS_MENSAGEM)[number];
export type TipoMensagem = (typeof TIPOS_MENSAGEM)[number];
export type SituacaoMensagem = (typeof SITUACOES_MENSAGEM)[number];

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const telefoneE164 = z.string().regex(/^\+[1-9]\d{7,14}$/);

/* ---------- Entradas ---------- */

export const conectarWhatsappEntrada = z.strictObject({ confirmoNumeroDedicado: z.literal(true) });
export const atualizarWhatsappEntrada = z
  .strictObject({
    tetoDiario: z.number().int().min(1).max(TETO_DIARIO_MAXIMO).optional(),
    janela: z
      .strictObject({ inicio: hora, fim: hora })
      .refine((j) => j.inicio < j.fim, { message: "janela_invertida" })
      .optional(),
    respostaAutomatica: z.string().trim().min(1).max(1000).optional(),
    canalAtendimento: z.string().trim().max(300).nullable().optional(),
  })
  .refine((e) => Object.keys(e).length > 0, { message: "vazio" });
export const testeWhatsappEntrada = z.strictObject({ telefone: telefoneE164 });
export const listarMensagensConsulta = z.strictObject({
  canal: z.enum(CANAIS_MENSAGEM).optional(),
  situacao: z.enum(SITUACOES_MENSAGEM).optional(),
  tipo: z.enum(TIPOS_MENSAGEM).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(20),
});

/* ---------- Respostas ---------- */

export type ConfigWhatsapp = {
  situacao: SituacaoWhatsapp;
  /** +55 11 9••••-1234 */
  numeroMascarado: string | null;
  tetoDiario: number;
  janela: { inicio: string; fim: string };
  respostaAutomatica: string;
  canalAtendimento: string | null;
  enviadasHoje: number;
};
/** `qr` é a imagem pronta para o `<img>`: `data:image/png;base64,...` (a CSP já aceita `data:`). */
export type QrCode = { qr: string; expiraEm: string };
export type SituacaoDoQr = QrCode | { situacao: "conectado" };
export type MensagemHistorico = {
  id: string;
  tipo: TipoMensagem;
  canal: CanalMensagem | null;
  destinoMascarado: string;
  situacao: SituacaoMensagem;
  criadaEm: string;
  enviadaEm: string | null;
};

/* ---------- Rotas ---------- */

export const ROTAS_V1_WHATSAPP = {
  whatsapp: "/api/v1/whatsapp", // GET → ConfigWhatsapp · PATCH atualizarWhatsappEntrada (dono) → ConfigWhatsapp · DELETE (dono) → 204
  conectar: "/api/v1/whatsapp/conectar", // POST conectarWhatsappEntrada (dono) → 202 QrCode
  qr: "/api/v1/whatsapp/qr", // GET → SituacaoDoQr
  teste: "/api/v1/whatsapp/teste", // POST testeWhatsappEntrada (dono, 3 por dia) → 202
  mensagens: "/api/v1/mensagens", // GET listarMensagensConsulta (dono e analista) → lista de MensagemHistorico
  webhookWhatsapp: (instancia: string) => `/api/v1/webhooks/whatsapp/${instancia}`, // POST com x-conforma-token → 200
} as const;
