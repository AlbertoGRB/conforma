import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { join, resolve } from "node:path";
import { montarLoteDeDemonstracao } from "./lote-de-demonstracao.ts";

/*
 * Sobe o Conforma inteiro na máquina para testar: Supabase local, os dois motores da Receita, o worker
 * (porta 3001) e o site (porta 3000), já com o escritório fictício do seed.
 *
 *   pnpm demo             sobe o que faltar, aproveita o banco que já existe e gera o build do site
 *   pnpm demo --do-zero   apaga o banco local e recria só com o escritório de demonstração
 *   pnpm demo --dev       site em modo de desenvolvimento (sem build, cada tela compila na primeira visita)
 *   pnpm demo:parar       derruba o banco e os motores
 *
 * Ctrl+C para o site e o worker; o banco e os motores continuam no ar.
 */

const raiz = resolve(import.meta.dirname, "../..");
const ENV_DO_WEB = "apps/web/.env.local";
const SAIDA = join(raiz, "deploy/local/saida");
const LOTE = join(SAIDA, "lote-de-demonstracao.zip");
const doZero = process.argv.includes("--do-zero");
const modoDev = process.argv.includes("--dev");
const noWindows = process.platform === "win32";

function etapa(texto: string) {
  console.log(`\n▸ ${texto}`);
}

function falhar(texto: string): never {
  console.error(`\n✖ ${texto}`);
  process.exit(1);
}

function rodar(comando: string, args: string[]) {
  const r = spawnSync(comando, args, { cwd: raiz, stdio: "inherit", shell: noWindows });
  if (r.status !== 0) falhar(`o comando falhou: ${comando} ${args.join(" ")}`);
}

function funciona(comando: string, args: string[]): boolean {
  return spawnSync(comando, args, { cwd: raiz, stdio: "ignore", shell: noWindows }).status === 0;
}

/** Só os nomes das variáveis do .env.local; os valores nunca saem do arquivo. */
function nomesDoEnv(): Set<string> {
  const linhas = readFileSync(join(raiz, ENV_DO_WEB), "utf8").split(/\r?\n/);
  return new Set(linhas.flatMap((l) => /^\s*([A-Z0-9_]+)\s*=\s*\S/.exec(l)?.slice(1, 2) ?? []));
}

/** Valores locais para o que o .env.local não define. O que ele define vale sempre. */
function padroesLocais(definidas: Set<string>): Record<string, string> {
  const padroes: Record<string, string> = {
    URL_PUBLICA: "http://localhost:3000",
    // Chaves públicas de teste da Cloudflare: o anti-robô sempre passa.
    TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
    // Sem WhatsApp de verdade: a porta fechada faz a conexão aparecer como fora do ar.
    EVOLUTION_URL: "http://127.0.0.1:4011",
    EVOLUTION_API_KEY: "sem-evolution-na-maquina",
    EMAIL_ENTRADA_SEGREDO: "segredo-local-do-email-de-entrada",
    EMAIL_ENTRADA_DOMINIO: "entrada.localhost",
  };
  return Object.fromEntries(Object.entries(padroes).filter(([nome]) => !definidas.has(nome)));
}

async function esperar(url: string, segundos: number, nome: string) {
  const limite = Date.now() + segundos * 1000;
  while (Date.now() < limite) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (r.status < 500) return;
    } catch {
      // ainda subindo
    }
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  falhar(`${nome} não respondeu em ${segundos} s (${url}).`);
}

/** Alguém já responde nessa porta, em IPv4 ou IPv6? */
function portaOcupada(porta: number): Promise<boolean> {
  const tentar = (host: string) =>
    new Promise<boolean>((ok) => {
      const s = connect({ host, port: porta, timeout: 1000 });
      s.once("connect", () => (s.destroy(), ok(true)));
      s.once("timeout", () => (s.destroy(), ok(false)));
      s.once("error", () => ok(false));
    });
  return Promise.all([tentar("127.0.0.1"), tentar("::1")]).then((r) => r.some(Boolean));
}

/*
 * No banco local o pg_cron fica desligado (as provas do banco exigem isso). Enquanto a demonstração está
 * no ar, este relógio faz o papel dele para as rotinas da análise; sem ele a nota faltando não aparece.
 */
const ROTINAS_DA_DEMO = ["varrer_analises", "conferir_numeracao", "varrer_avisos"];

function dispararRotinas() {
  const sql = ROTINAS_DA_DEMO.map(
    (rotina) => `select public.fila_enviar('rotinas', '{"rotina": "${rotina}"}'::jsonb);`,
  ).join(" ");
  spawn("docker", ["exec", "supabase_db_conforma", "psql", "-U", "postgres", "-qtAc", sql], {
    stdio: "ignore",
  }).on("error", () => {});
}

const filhos: ChildProcess[] = [];

function encerrar() {
  for (const filho of filhos) {
    if (filho.pid === undefined || filho.exitCode !== null) continue;
    if (noWindows)
      spawnSync("taskkill", ["/pid", String(filho.pid), "/T", "/F"], { stdio: "ignore" });
    else filho.kill("SIGTERM");
  }
}

process.on("SIGINT", () => {
  console.log(
    "\nParando o site e o worker. O banco e os motores continuam no ar (pnpm demo:parar).",
  );
  encerrar();
  process.exit(0);
});

function iniciar(nome: string, comando: string, args: string[], env: Record<string, string>) {
  const filho = spawn(comando, args, {
    cwd: raiz,
    env: { ...process.env, ...env },
    stdio: ["ignore", "inherit", "inherit"],
    shell: noWindows && comando !== process.execPath,
  });
  filho.on("exit", (codigo) => {
    if (codigo !== 0 && codigo !== null) {
      console.error(`\n✖ ${nome} parou (código ${codigo}).`);
      encerrar();
      process.exit(1);
    }
  });
  filhos.push(filho);
}

// ---------------------------------------------------------------------------------------------------

if (!existsSync(join(raiz, ENV_DO_WEB))) {
  falhar(
    `falta o ${ENV_DO_WEB}. Copie o .env.example da raiz para lá e preencha com o que o "pnpm exec supabase status" mostra.`,
  );
}
if (!funciona("docker", ["info"]))
  falhar("o Docker não está rodando. Abra o Docker Desktop e tente de novo.");
for (const porta of [3000, 3001]) {
  if (await portaOcupada(porta)) {
    falhar(
      `a porta ${porta} já está em uso, provavelmente por outro projeto rodando (npm run dev, pnpm dev).` +
        ` Feche esse programa e rode "pnpm demo" de novo.` +
        (noWindows
          ? ` Para achar quem usa: netstat -ano | findstr :${porta}`
          : ` Para achar quem usa: lsof -i :${porta}`),
    );
  }
}

etapa("Banco local (Supabase)");
if (!funciona("pnpm", ["exec", "supabase", "status"])) rodar("pnpm", ["exec", "supabase", "start"]);
if (doZero) rodar("pnpm", ["exec", "supabase", "db", "reset"]);
else rodar("pnpm", ["exec", "supabase", "migration", "up"]);

etapa("Motores da Receita (na primeira vez o build das imagens demora alguns minutos)");
rodar("docker", [
  "compose",
  "--env-file",
  "deploy/motores/versao.env",
  "-f",
  "deploy/motores/compose.yml",
  "up",
  "-d",
  "--wait",
]);

etapa("Gerador de DANFSe no navegador");
if (existsSync(join(raiz, "apps/web/public/danfse/manifesto.json"))) {
  console.log("já gerado");
} else if (funciona("go", ["version"])) {
  rodar("pnpm", ["--filter", "@conforma/web", "danfse:build"]);
} else {
  console.log(
    "sem o Go 1.27 na máquina: a aba DANFSe da NFS-e fica indisponível (o resto funciona).",
  );
}

etapa("Lote de notas de demonstração");
mkdirSync(SAIDA, { recursive: true });
writeFileSync(LOTE, montarLoteDeDemonstracao());
console.log(LOTE);

const extras = padroesLocais(nomesDoEnv());

if (!modoDev) {
  etapa("Build do site (uns dois minutos)");
  rodar("pnpm", ["--filter", "@conforma/web", "build"]);
}

etapa("Worker e site");
iniciar("o worker", process.execPath, [`--env-file=${ENV_DO_WEB}`, "apps/worker/src/servidor.ts"], {
  ...extras,
  PORT: "3001",
  MOTOR_REGIME_URL: "http://localhost:18080",
  MOTOR_SIMPLES_URL: "http://localhost:18082",
});
iniciar(
  "o site",
  "pnpm",
  ["--filter", "@conforma/web", modoDev ? "dev" : "start", "-p", "3000"],
  extras,
);
await esperar("http://127.0.0.1:3001/saude", 60, "O worker");
await esperar("http://localhost:3000/entrar", 180, "O site");
dispararRotinas();
setInterval(dispararRotinas, 60_000);

console.log(`
──────────────────────────────────────────────────────────────────────
  Conforma no ar: http://localhost:3000

  Entre com  dono@aurora.test  e a senha  aurora-local-2026
  (analista@aurora.test e leitura@aurora.test usam a mesma senha)

  Importe as notas de demonstração em "Importar notas":
    ${LOTE}

  E-mails que o sistema manda (confirmação, convite): http://127.0.0.1:54324

  Ctrl+C para parar o site e o worker.
──────────────────────────────────────────────────────────────────────`);
