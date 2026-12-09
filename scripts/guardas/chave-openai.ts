import { guardaDeNomeSecreto, type Violacao } from "./arquivos.ts";

const PERMITIDOS = [
  // Quem lê a chave e fala com a OpenAI é só o pacote da IA; web e worker recebem a porta pronta.
  "packages/ia/**",
  ".env.example",
  "*.md",
  "scripts/guardas/**",
  // Os e2e zeram a chave para a IA ficar desligada; o Supabase local lê a do Studio.
  "playwright.config.ts",
  "supabase/config.toml",
];

export function guardaChaveOpenai(raiz: string): Violacao[] {
  return guardaDeNomeSecreto("chave openai", raiz, /OPENAI_API_KEY/, PERMITIDOS);
}
