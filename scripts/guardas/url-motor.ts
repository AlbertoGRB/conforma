import { guardaDeNomeSecreto, type Violacao } from "./arquivos.ts";

const PERMITIDOS = [
  "packages/motor-receita/**",
  ".env.example",
  "deploy/**",
  ".github/workflows/motores.yml",
  ".github/workflows/vigia-motores.yml",
  "*.md",
  "scripts/guardas/**",
  // O e2e repassa ao worker as portas locais dos motores; nenhuma tela ou rota lê a URL.
  "playwright.config.ts",
];

export function guardaUrlMotor(raiz: string): Violacao[] {
  return guardaDeNomeSecreto("url_motor", raiz, /MOTOR_(REGIME|SIMPLES)_URL/, PERMITIDOS);
}
