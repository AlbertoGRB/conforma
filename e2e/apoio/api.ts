import { expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { SENHA_FORTE, TOKEN_DE_TESTE_DO_TURNSTILE, mascarar } from "./dados.ts";
import { esperarEmail, linkDoEmail } from "./mailpit.ts";

/** O servidor só aceita escrita com `Origin` igual ao endereço público do web. */
export const ORIGEM = "http://localhost:3000";
const CABECALHOS = { origin: ORIGEM };

export type Pessoa = { nome: string; email: string; senha: string };

export async function dados<T>(resposta: APIResponse): Promise<T> {
  const corpo = (await resposta.json()) as { dados: T };
  return corpo.dados;
}

export function pedirEscrita(
  api: APIRequestContext,
  metodo: "POST" | "PATCH" | "DELETE" | "PUT",
  caminho: string,
  corpo?: unknown,
) {
  return api.fetch(caminho, {
    method: metodo,
    headers: CABECALHOS,
    ...(corpo === undefined ? {} : { data: corpo }),
  });
}

/** Cria a conta e confirma o e-mail pelo link do Mailpit, como a pessoa faria. */
export async function criarContaConfirmada(api: APIRequestContext, pessoa: Pessoa) {
  const criada = await pedirEscrita(api, "POST", "/api/v1/publico/contas", {
    nome: pessoa.nome,
    email: pessoa.email,
    senha: pessoa.senha,
    tokenTurnstile: TOKEN_DE_TESTE_DO_TURNSTILE,
  });
  expect(criada.status(), await criada.text()).toBe(201);
  const email = await esperarEmail(pessoa.email, "Confirm");
  const link = linkDoEmail(email, "/auth/v1/verify");
  const confirmada = await api.get(link);
  expect(confirmada.ok()).toBe(true);
}

export async function entrarPelaApi(api: APIRequestContext, email: string, senha: string) {
  const resposta = await pedirEscrita(api, "POST", "/api/v1/publico/sessoes", { email, senha });
  expect(resposta.status(), "entrar").toBe(200);
}

export async function criarEscritorioPelaApi(
  api: APIRequestContext,
  e: { cnpj: string; nome: string; nomeExibicao: string },
) {
  const resposta = await pedirEscrita(api, "POST", "/api/v1/escritorios", {
    cnpj: mascarar(e.cnpj),
    nome: e.nome,
    nomeExibicao: e.nomeExibicao,
    aceites: ["termos", "privacidade", "dpa"].map((documento) => ({
      documento,
      versao: "2026-11-24",
    })),
  });
  expect(resposta.status(), "criar escritório").toBe(201);
}

/** Pessoa nova com escritório próprio e a sessão já aberta no `api` (que é o mesmo cookie do navegador). */
export async function prepararDono(
  api: APIRequestContext,
  e: { email: string; cnpj: string; nome: string },
): Promise<Pessoa> {
  const pessoa = { nome: "Dono E2E", email: e.email, senha: SENHA_FORTE };
  await criarContaConfirmada(api, pessoa);
  await entrarPelaApi(api, pessoa.email, pessoa.senha);
  await criarEscritorioPelaApi(api, { cnpj: e.cnpj, nome: e.nome, nomeExibicao: pessoa.nome });
  return pessoa;
}
