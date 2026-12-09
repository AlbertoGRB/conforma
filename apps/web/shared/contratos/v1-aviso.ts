/**
 * Contrato congelado da api/v1 de detalhe da nota e aviso ao cliente (spec 006), só a parte de API.
 * Recusa por regra de negócio é 422 REGRA_DE_NEGOCIO com `detalhes: [{ campo, codigo }]`, e o código
 * vem de MOTIVOS_DE_REGRA_DO_AVISO; conta suspensa devolve CONTA_SUSPENSA (008). Nota, causa, contato
 * ou cliente de outro escritório devolve 404. Valores em reais saem como `Decimal` em texto; datas em ISO.
 */
import { z } from "zod";
import type { Decimal } from "@conforma/dominio/motor";
import type { CodigoDePendencia } from "@conforma/dominio/analise";
import type { PedidoDeTexto } from "@conforma/dominio/redacao";
import { CANAIS_MENSAGEM, type CanalMensagem } from "./v1-whatsapp";

export const TETO_DE_ITENS_DO_AVISO = 5;
export const SITUACOES_DO_AVISO = [
  "pedido",
  "na_fila",
  "enviada",
  "entregue",
  "lida",
  "caiu_para_email",
  "falhou",
  "descartada",
] as const;
export const ORIGENS_DO_TEXTO = ["ia", "reserva"] as const;
export const MOTIVOS_DE_REGRA_DO_AVISO = [
  "CONTATO_NAO_RECEBE_AVISOS",
  "CONTATO_SEM_CANAL",
  "CLIENTE_INATIVO",
  "NADA_PARA_AVISAR",
  "TEXTO_COM_DADO_PESSOAL",
] as const;
export type SituacaoDoAviso = (typeof SITUACOES_DO_AVISO)[number];
export type MotivoDeRegraDoAviso = (typeof MOTIVOS_DE_REGRA_DO_AVISO)[number];

const pagina = z.coerce.number().int().min(1).default(1);
const porPagina = z.coerce.number().int().min(1).max(100).default(20);

/* ---------- Entradas ---------- */

const itemDoAviso = z.strictObject({
  causaId: z.uuid(),
  /** Sem a lista, vale a causa inteira. */
  notaIds: z.array(z.uuid()).min(1).max(200).optional(),
});
export const rascunhoDoAvisoEntrada = z.strictObject({
  clienteId: z.uuid(),
  contatoId: z.uuid(),
  canal: z.enum(CANAIS_MENSAGEM),
  itens: z
    .array(itemDoAviso)
    .min(1)
    .max(TETO_DE_ITENS_DO_AVISO)
    .refine((l) => new Set(l.map((i) => i.causaId)).size === l.length, {
      message: "causa_repetida",
    }),
});
export const enviarAvisoEntrada = rascunhoDoAvisoEntrada.extend({
  assunto: z.string().trim().min(1).max(150),
  texto: z.string().trim().min(1).max(3000),
  /** Informativo: não autoriza nada. */
  origemDoTexto: z.enum(ORIGENS_DO_TEXTO),
  editado: z.boolean(),
});
export const listarAvisosConsulta = z.strictObject({
  clienteId: z.uuid().optional(),
  causaId: z.uuid().optional(),
  notaId: z.uuid().optional(),
  situacao: z.enum(SITUACOES_DO_AVISO).optional(),
  pagina,
  porPagina,
});
export const semCorpo = z.strictObject({});

/* ---------- Respostas ---------- */

export type ItemDaNota = {
  n: number;
  /** Só NF-e e NFC-e, até 300 caracteres. */
  descricao: string | null;
  ncm: string | null;
  nbs: string | null;
  cfop: string | null;
  quantidade: Decimal | null;
  unidade: string | null;
  cst: string | null;
  cClassTrib: string | null;
  componentes: {
    vProd: Decimal;
    vFrete: Decimal;
    vSeg: Decimal;
    vOutro: Decimal;
    vDesc: Decimal;
    vICMS: Decimal;
    vFCP: Decimal;
    vPIS: Decimal;
    vCOFINS: Decimal;
  };
};
export type DadosDaNota = {
  notaId: string;
  ambiente: "producao" | "homologacao";
  emitente: {
    cnpj: string;
    razaoSocial: string;
    uf: string | null;
    municipioIbge: string | null;
    regime: "simples" | "normal" | "mei" | "nao_informado";
  };
  /** CPF nunca. */
  destinatario: {
    tipo: "cnpj" | "cpf" | "exterior" | "ausente";
    cnpj: string | null;
    uf: string | null;
    municipioIbge: string | null;
  };
  municipioFatoGerador: string | null;
  itens: ItemDaNota[];
  nfse: {
    cIndOp: string | null;
    cLocalidadeIncid: string | null;
    cTribNac: string | null;
    opSimpNac: string | null;
    vServ: Decimal;
    vDescIncond: Decimal;
    vISSQN: Decimal;
    vPIS: Decimal;
    vCOFINS: Decimal;
    vIBSTot: Decimal | null;
    municipioPrestador: string | null;
    municipioTomador: string | null;
    municipioPrestacao: string | null;
  } | null;
  danfse: {
    disponivel: boolean;
    motivo: "nao_e_nfse" | "xml_apagado" | null;
    situacao: "valida" | "cancelada";
    xmlApagadoEm: string | null;
  };
};

export type ItemDoRascunho = {
  causaId: string;
  codigo: CodigoDePendencia;
  titulo: string;
  /** Rótulos "NF-e 18.204", até 8. */
  notas: string[];
  notasTotal: number;
};
export type RascunhoDoAviso = {
  /** Valores preenchidos, rodapé incluído, pronto para editar. */
  texto: string;
  assunto: string;
  /** Do TextoRedigido da 017. */
  origem: "ia" | "reserva";
  motivo: string | null;
  modelo: string | null;
  /** O que o Mensageiro usaria agora (pode diferir do pedido). */
  canal: CanalMensagem;
  itens: ItemDoRascunho[];
  avisadasRecentemente: number;
  /** Para "ver o que a IA recebeu": marcadores, nunca valores. */
  pedidoParaIA: PedidoDeTexto;
};

export type ItemDoAviso = {
  causaId: string;
  codigo: CodigoDePendencia;
  titulo: string;
  notasTotal: number;
  escopo: "causa" | "notas";
};
export type Aviso = {
  id: string;
  clienteId: string;
  clienteNome: string;
  contatoId: string | null;
  contatoNome: string | null;
  situacao: SituacaoDoAviso;
  motivoDaFalha: string | null;
  canalPedido: CanalMensagem;
  canal: CanalMensagem | null;
  destinoMascarado: string | null;
  origemDoTexto: "ia" | "reserva";
  editado: boolean;
  modelo: string | null;
  itens: ItemDoAviso[];
  pedidoPor: { usuarioId: string; nome: string };
  criadoEm: string;
  agendadaPara: string | null;
  enviadaEm: string | null;
};
/** Nulo depois de 90 dias. */
export type AvisoComTexto = Aviso & { texto: string | null };

/* ---------- Rotas ---------- */

export const ROTAS_V1_AVISO = {
  /** GET → DadosDaNota (grava nota.vista) */
  dadosDaNota: (id: string) => `/api/v1/notas/${id}/dados`,
  /** POST semCorpo (dono, analista) → 204 */
  cpfExibido: (id: string) => `/api/v1/notas/${id}/cpf-exibido`,
  /** POST rascunhoDoAvisoEntrada → RascunhoDoAviso */
  rascunho: "/api/v1/avisos/rascunho",
  /** GET listarAvisosConsulta → lista de Aviso · POST enviarAvisoEntrada (Idempotency-Key) → 202 Aviso */
  avisos: "/api/v1/avisos",
  /** GET → AvisoComTexto */
  aviso: (id: string) => `/api/v1/avisos/${id}`,
} as const;
