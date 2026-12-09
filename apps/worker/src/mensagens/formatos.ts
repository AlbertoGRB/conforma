/** Validação das duas filas da spec 016. Os tipos de cada mensagem ficam em `@conforma/dominio/mensagem`. */
import type { EventoWhatsapp, MensagemDaFilaMensagens } from "@conforma/dominio/mensagem";
import { z } from "zod";

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const telefoneE164 = z.string().regex(/^\+[1-9]\d{7,14}$/);
const nomeDaInstancia = z.string().min(1).max(100);
const idDoEvento = z.string().min(1).max(200);

export const esquemaDaFilaMensagens: z.ZodType<MensagemDaFilaMensagens> = z.strictObject({
  mensagemId: uuid,
  preferencia: z.enum(["whatsapp", "email", "auto"]).optional(),
  telefone: telefoneE164.optional(),
});

export const esquemaDosEventos: z.ZodType<EventoWhatsapp> = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("conexao"),
    instancia: nomeDaInstancia,
    estado: z.enum(["conectado", "desconectado", "aguardando_qr"]),
    numero: z
      .string()
      .regex(/^\d{8,15}$/)
      .optional(),
    idEvento: idDoEvento,
  }),
  z.strictObject({
    tipo: z.literal("entrega"),
    instancia: nomeDaInstancia,
    idMensagemExterno: z.string().min(1).max(200),
    situacao: z.enum(["entregue", "lida"]),
    idEvento: idDoEvento,
  }),
  z.strictObject({
    tipo: z.literal("recebida"),
    instancia: nomeDaInstancia,
    de: telefoneE164,
    idEvento: idDoEvento,
  }),
]);
