import { guardaDeNomeSecreto, type Violacao } from "./arquivos.ts";

const PERMITIDOS = [
  "apps/web/adapters/supabase/admin.ts",
  "apps/worker/**",
  ".env.example",
  "*.md",
  "scripts/guardas/**",
  // Testes e2e contra o Supabase local, com a chave lida do .env.local (decisão do Alberto, 24/11/2026).
  // Só estes dois, pelo nome: arquivo novo de teste que precisar da chave volta para decisão.
  "e2e/apoio/supabase.ts",
  "playwright.config.ts",
];

export function guardaServiceRole(raiz: string): Violacao[] {
  return guardaDeNomeSecreto("service_role", raiz, /SUPABASE_SERVICE_ROLE_KEY/, PERMITIDOS);
}
