import { existsSync, mkdirSync, statSync } from "node:fs";
import { request } from "@playwright/test";
import { ESTADO_DO_SEED, type PessoaDoSeed } from "./apoio/dados.ts";
import { entrarPelaApi } from "./apoio/api.ts";
import { aceitarTermosDoSeed } from "./apoio/supabase.ts";
import { SENHA_DO_SEED, ipUnico } from "./apoio/dados.ts";

/**
 * Entra uma vez por pessoa do seed e guarda a sessão. O limite de entrar é de 5 por e-mail a cada
 * 15 minutos: se cada teste entrasse de novo, duas rodadas seguidas já passariam dele. Pelo mesmo motivo,
 * a sessão guardada há menos de 30 minutos é reaproveitada em vez de entrar de novo.
 */
const REAPROVEITAR_POR_MS = 30 * 60 * 1000;

export default async function prepararSessoes() {
  mkdirSync("e2e/.auth", { recursive: true });
  await aceitarTermosDoSeed();
  for (const pessoa of Object.keys(ESTADO_DO_SEED) as PessoaDoSeed[]) {
    const arquivo = ESTADO_DO_SEED[pessoa];
    if (existsSync(arquivo) && Date.now() - statSync(arquivo).mtimeMs < REAPROVEITAR_POR_MS)
      continue;
    const api = await request.newContext({
      baseURL: "http://localhost:3000",
      extraHTTPHeaders: { "x-real-ip": ipUnico() },
    });
    await entrarPelaApi(api, `${pessoa}@aurora.test`, SENHA_DO_SEED);
    await api.storageState({ path: ESTADO_DO_SEED[pessoa] });
    await api.dispose();
  }
}
