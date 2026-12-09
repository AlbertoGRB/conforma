import nodemailer from "nodemailer";
import { exigirVariavel } from "@/server/ambiente";
import type { EnviadorEmail } from "@/server/portas";
import { montarEmailDeConvite } from "./convite";

/** Envia por SMTP: o Mailpit do Supabase local no desenvolvimento e no CI, o fornecedor em produção. */
export function criarEnviadorSmtp(): EnviadorEmail {
  const usuario = process.env.SMTP_USUARIO;
  const senha = process.env.SMTP_SENHA;
  const transporte = nodemailer.createTransport({
    host: exigirVariavel("SMTP_HOST"),
    port: Number(process.env.SMTP_PORTA ?? 587),
    secure: process.env.SMTP_SEGURO === "true",
    ...(usuario && senha ? { auth: { user: usuario, pass: senha } } : {}),
    connectionTimeout: 5000,
    socketTimeout: 10000,
  });
  const remetente = exigirVariavel("EMAIL_REMETENTE");

  return {
    async enviarConvite(convite) {
      const { assunto, texto, html } = montarEmailDeConvite(convite);
      await transporte.sendMail({
        from: remetente,
        to: convite.para,
        subject: assunto,
        text: texto,
        html,
      });
    },
  };
}
