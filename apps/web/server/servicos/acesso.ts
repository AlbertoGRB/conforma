import type { z } from "zod";
import type {
  criarContaEntrada,
  entrarEntrada,
  esqueciSenhaEntrada,
  Eu,
} from "@/shared/contratos/v1";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import { limitarTaxa } from "../limitar-taxa";
import { montarEu } from "./escritorio";

const turnstileInvalido = () =>
  new ErroDeRota("VALIDACAO", "Não foi possível confirmar que você é uma pessoa. Tente de novo.", [
    { campo: "tokenTurnstile", codigo: "invalido" },
  ]);

/** Cadastro com e-mail que já existe responde igual ao de e-mail novo: o Supabase não acusa a diferença. */
export async function criarConta(
  ip: string,
  entrada: z.output<typeof criarContaEntrada>,
): Promise<{ confirmarEmail: boolean }> {
  const d = await dependencias();
  if (!(await d.turnstile(entrada.tokenTurnstile, ip))) throw turnstileInvalido();
  const resultado = await d.autenticacao.criarConta(
    { nome: entrada.nome, email: entrada.email, senha: entrada.senha },
    `${d.urlPublica()}/auth/callback?tipo=confirmacao`,
  );
  if (resultado === "senha_fraca") {
    throw new ErroDeRota("VALIDACAO", "Escolha uma senha mais forte.", [
      { campo: "senha", codigo: "senha_fraca" },
    ]);
  }
  if (resultado === "ja_existe") {
    throw new ErroDeRota("VALIDACAO", "Este e-mail já tem conta. Entre com ele.", [
      { campo: "email", codigo: "ja_existe" },
    ]);
  }
  return { confirmarEmail: resultado === "ok" };
}

export async function entrar(entrada: z.output<typeof entrarEntrada>): Promise<Eu> {
  const d = await dependencias();
  await limitarTaxa("entrar_email", entrada.email);
  const usuario = await d.autenticacao.entrar(entrada.email, entrada.senha);
  if (!usuario) throw new ErroDeRota("SEM_SESSAO", "E-mail ou senha incorretos.");
  return montarEu(usuario);
}

export async function esqueciSenha(
  ip: string,
  entrada: z.output<typeof esqueciSenhaEntrada>,
): Promise<{ enviado: true }> {
  const d = await dependencias();
  if (!(await d.turnstile(entrada.tokenTurnstile, ip))) throw turnstileInvalido();
  await limitarTaxa("esqueci_senha_email", entrada.email);
  await d.autenticacao.pedirRecuperacao(
    entrada.email,
    `${d.urlPublica()}/auth/callback?tipo=recuperacao`,
  );
  return { enviado: true };
}

export async function sair(): Promise<void> {
  const d = await dependencias();
  await d.autenticacao.sair();
}

export async function trocarSenha(senha: string): Promise<void> {
  const d = await dependencias();
  await d.autenticacao.trocarSenha(senha);
}

/** Troca o código do link do e-mail por sessão e diz para onde mandar a pessoa. */
export async function destinoDoCallback(
  code: string | null,
  tipo: "confirmacao" | "recuperacao",
): Promise<string> {
  const d = await dependencias();
  const entrou = code ? await d.autenticacao.trocarCodigoPorSessao(code) : false;
  if (tipo === "recuperacao")
    return entrou ? "/redefinir-senha" : "/esqueci-senha?aviso=link_invalido";
  // O Supabase já confirmou o e-mail ao abrir o link; sem o cookie do navegador de origem a pessoa só precisa entrar.
  return entrou ? "/boas-vindas" : "/entrar?aviso=email_confirmado";
}
