/** Contrato congelado da api/v1 do resumo da manhã (spec 013). */
import { z } from "zod";
import type { Papel } from "./v1";

/** Os mesmos 10 a 15 dígitos que a tabela `preferencia_resumo` aceita. */
export const telefoneE164 = z.string().regex(/^\+[1-9]\d{9,14}$/);

/* ---------- Entradas ---------- */

/**
 * O e-mail vem ligado para todos e a pessoa desliga aqui ou pelo link do e-mail. O número de WhatsApp
 * nunca entra por aqui: só pela confirmação com código (`pedirCodigoDoResumoEntrada` e
 * `confirmarTelefoneDoResumoEntrada`). Daqui a pessoa só pode retirar o número.
 */
export const salvarPreferenciaDoResumoEntrada = z.strictObject({
  emailLigado: z.boolean(),
  retirarWhatsapp: z.boolean(),
});

/** Pede um código de 6 dígitos, enviado por WhatsApp ao número informado. */
export const pedirCodigoDoResumoEntrada = z.strictObject({ telefone: telefoneE164 });

/** O código que chegou no WhatsApp: 6 dígitos. */
export const confirmarTelefoneDoResumoEntrada = z.strictObject({
  codigo: z.string().regex(/^\d{6}$/),
});

/** Link do e-mail: o token vai no corpo, nunca em URL de API. */
export const descadastrarDoResumoEntrada = z.strictObject({
  token: z.string().min(20).max(200),
});

/* ---------- Respostas ---------- */

export type ItemDoResumo = { rotulo: string; href: string };

export type TextoDoResumo = {
  texto: string;
  origem: "ia" | "reserva";
  /** Quando o texto foi escrito, ISO. */
  criadoEm: string;
};

export type ResumoDeHoje = {
  /** O dia de Brasília, `AAAA-MM-DD`. */
  dia: string;
  papel: Papel;
  /** Sem novidade nenhuma: a tela diz que está tudo em dia e o e-mail nem sai. */
  vazio: boolean;
  /** A lista que o sistema monta na hora, com o link da fila certa de cada item. */
  lista: ItemDoResumo[];
  /** O texto de hoje, se o resumo já foi escrito para esta pessoa. Abrir a tela nunca chama a IA. */
  texto: TextoDoResumo | null;
};

export type PreferenciaDoResumo = {
  emailLigado: boolean;
  /** O número já confirmado com o código; sem confirmação o canal WhatsApp conta como desligado. */
  whatsappTelefone: string | null;
  /** Quando o código foi confirmado. */
  whatsappAceitoEm: string | null;
  /** O WhatsApp do escritório precisa estar conectado para o código sair e o resumo chegar. */
  whatsappDoEscritorioConectado: boolean;
};

export type PedidoDeCodigoDoResumo = {
  /** Até quando o código vale, ISO. */
  validoAte: string;
};

export type ResultadoDoDescadastro = { descadastrado: boolean };

/* ---------- Rotas ---------- */

export const ROTAS_V1_RESUMO = {
  resumo: "/api/v1/resumo", // GET → ResumoDeHoje
  preferencias: "/api/v1/resumo/preferencias", // GET → PreferenciaDoResumo · PUT salvarPreferenciaDoResumoEntrada → PreferenciaDoResumo
  codigoWhatsapp: "/api/v1/resumo/whatsapp/codigo", // POST pedirCodigoDoResumoEntrada → PedidoDeCodigoDoResumo (202)
  confirmarWhatsapp: "/api/v1/resumo/whatsapp/confirmar", // POST confirmarTelefoneDoResumoEntrada → PreferenciaDoResumo
  descadastro: "/api/v1/publico/resumo/descadastro", // POST descadastrarDoResumoEntrada → ResultadoDoDescadastro
} as const;
