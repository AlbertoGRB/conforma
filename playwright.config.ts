import { readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import {
  DOMINIO_DO_EMAIL_DE_ENTRADA,
  SEGREDO_DO_EMAIL_DE_ENTRADA,
  SEGREDO_DO_HASH_DE_DESTINO,
} from "./e2e/apoio/ambiente.ts";

const PORTA_DO_WEB = 3000;
const PORTA_DO_CNPJ_FALSO = 4010;
const PORTA_DO_WORKER = 3001;
const SO_PRODUCAO = process.env.E2E_PRODUCAO === "1";

/**
 * O e2e lê os e-mails no Mailpit, então o web sempre envia para ele, mesmo que o .env.local aponte
 * para o Resend: o Next não troca uma variável que já chega definida. Sem isso, cada rodada mandaria
 * e-mail de verdade para os endereços fictícios dos testes.
 */
const SMTP_DO_MAILPIT = {
  SMTP_HOST: "127.0.0.1",
  SMTP_PORTA: "54325",
  SMTP_SEGURO: "false",
  SMTP_USUARIO: "",
  SMTP_SENHA: "",
  EMAIL_REMETENTE: "Conforma <nao-responda@conforma.localhost>",
};

/** O worker lê o mesmo banco do web: pega a URL e a chave de serviço do .env.local do web. */
function variaveisDoSupabase(): Record<string, string> {
  const linhas = readFileSync("apps/web/.env.local", "utf8").split(/\r?\n/);
  const todas = Object.fromEntries(
    linhas.flatMap((l) => {
      const achou = /^([A-Z_]+)=(.*)$/.exec(l.trim());
      return achou ? [[achou[1]!, achou[2]!.replace(/^["']|["']$/g, "")]] : [];
    }),
  );
  return {
    SUPABASE_URL: todas["SUPABASE_URL"] ?? "",
    SUPABASE_SERVICE_ROLE_KEY: todas["SUPABASE_SERVICE_ROLE_KEY"] ?? "",
  };
}

/**
 * O web sobe na 3000 porque o Supabase local só aceita esse endereço nos links de e-mail
 * (`site_url` em supabase/config.toml). As três fontes de CNPJ apontam para um servidor falso local:
 * nenhum e2e chama a BrasilAPI, o OpenCNPJ nem a Minha Receita de verdade.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./e2e/preparar-sessoes.ts",
  outputDir: "./test-results",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORTA_DO_WEB}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "pt-BR",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/servidor-cnpj-falso.ts",
      url: `http://127.0.0.1:${PORTA_DO_CNPJ_FALSO}/saude`,
      env: { PORTA_DO_CNPJ_FALSO: String(PORTA_DO_CNPJ_FALSO) },
      reuseExistingServer: false,
    },
    {
      command: SO_PRODUCAO
        ? "pnpm --filter @conforma/web build && pnpm --filter @conforma/web start -p 3000"
        : "pnpm --filter @conforma/web dev -p 3000",
      url: `http://localhost:${PORTA_DO_WEB}/entrar`,
      timeout: 300_000,
      reuseExistingServer: false,
      // O log do web vai para a saída da rodada: a sonda de LGPD procura nele os dados fictícios.
      stdout: "pipe",
      env: {
        URL_PUBLICA: `http://localhost:${PORTA_DO_WEB}`,
        ...SMTP_DO_MAILPIT,
        CNPJ_URL_BRASILAPI: `http://127.0.0.1:${PORTA_DO_CNPJ_FALSO}/brasilapi/`,
        CNPJ_URL_OPENCNPJ: `http://127.0.0.1:${PORTA_DO_CNPJ_FALSO}/opencnpj/`,
        CNPJ_URL_MINHA_RECEITA: `http://127.0.0.1:${PORTA_DO_CNPJ_FALSO}/minhareceita/`,
        // Chaves públicas de teste da Cloudflare: o servidor confere o token e o teste sempre passa.
        TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
        EMAIL_ENTRADA_SEGREDO: SEGREDO_DO_EMAIL_DE_ENTRADA,
        DESTINO_HASH_SEGREDO: SEGREDO_DO_HASH_DE_DESTINO,
        EMAIL_ENTRADA_DOMINIO: DOMINIO_DO_EMAIL_DE_ENTRADA,
        // Sem Evolution de verdade: o endereço aponta para uma porta fechada, como se ela estivesse fora do ar.
        EVOLUTION_URL: "http://127.0.0.1:4011",
        EVOLUTION_API_KEY: "chave-de-teste-sem-evolution",
        // Sem IA de verdade: o texto do aviso e o recado do relatório saem da reserva.
        OPENAI_API_KEY: "",
      },
    },
    {
      // Sem o worker os lotes ficam parados na fila `lotes`.
      command: "node apps/worker/src/servidor.ts",
      stdout: "pipe",
      url: `http://127.0.0.1:${PORTA_DO_WORKER}/saude`,
      reuseExistingServer: false,
      env: {
        PORT: String(PORTA_DO_WORKER),
        DESTINO_HASH_SEGREDO: SEGREDO_DO_HASH_DE_DESTINO,
        URL_PUBLICA: `http://localhost:${PORTA_DO_WEB}`,
        // Motores oficiais da Receita em contêiner local (docker start motores-motor-*).
        MOTOR_REGIME_URL: process.env.MOTOR_REGIME_URL ?? "http://localhost:18080",
        MOTOR_SIMPLES_URL: process.env.MOTOR_SIMPLES_URL ?? "http://localhost:18082",
        EVOLUTION_URL: "http://127.0.0.1:4011",
        EVOLUTION_API_KEY: "chave-de-teste-sem-evolution",
        ...variaveisDoSupabase(),
      },
    },
  ],
});
