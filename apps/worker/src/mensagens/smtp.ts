import nodemailer from "nodemailer";
import { exigirVariavel } from "../ambiente.ts";
import type { EnviadorDeEmail } from "./portas.ts";

/** E-mail de reserva e alertas por SMTP, com as mesmas variáveis do web (Mailpit no local). */
export function criarEnviadorSmtp(): EnviadorDeEmail {
  const usuario = process.env["SMTP_USUARIO"];
  const senha = process.env["SMTP_SENHA"];
  const transporte = nodemailer.createTransport({
    host: exigirVariavel("SMTP_HOST"),
    port: Number(process.env["SMTP_PORTA"] ?? 587),
    secure: process.env["SMTP_SEGURO"] === "true",
    ...(usuario && senha ? { auth: { user: usuario, pass: senha } } : {}),
    connectionTimeout: 5000,
    socketTimeout: 10000,
  });
  const remetente = exigirVariavel("EMAIL_REMETENTE");

  return {
    async enviar({ para, assunto, texto }) {
      await transporte.sendMail({ from: remetente, to: para, subject: assunto, text: texto });
    },
  };
}
