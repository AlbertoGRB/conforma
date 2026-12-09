/**
 * Prova migração nova e pgTAP numa transação desfeita, sem mexer no banco local compartilhado.
 *
 * Para cada teste de `supabase/testes` (ou só os passados na linha de comando), gera em
 * `supabase/.provas/` uma cópia que abre a transação, aplica as migrações que o banco local
 * ainda não tem e roda o teste, que termina em `rollback`. Assim várias branches provam
 * migrações diferentes no mesmo Supabase local, ao mesmo tempo, sem `db reset`.
 *
 * Uso: `pnpm db:provar` ou `pnpm db:provar supabase/testes/20_entrada_isolamento.test.sql`.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const raiz = process.cwd();
const pastaMigracoes = join(raiz, "supabase", "migrations");
const pastaTestes = join(raiz, "supabase", "testes");
const pastaProvas = join(raiz, "supabase", ".provas");
const CONTAINER = "supabase_db_conforma";

// No Windows o Git Bash nem sempre tem o Docker Desktop no PATH; o CLI do Supabase precisa dele.
const BINARIOS_DO_DOCKER = "C:/Program Files/Docker/Docker/resources/bin";
const ambiente =
  process.platform === "win32" && existsSync(BINARIOS_DO_DOCKER)
    ? { ...process.env, PATH: `${BINARIOS_DO_DOCKER};${process.env.PATH ?? ""}` }
    : process.env;

function docker(): string {
  const noWindows = `${BINARIOS_DO_DOCKER}/docker.exe`;
  return process.platform === "win32" && existsSync(noWindows) ? noWindows : "docker";
}

function versoesAplicadas(): Set<string> {
  const saida = execFileSync(
    docker(),
    [
      "exec",
      CONTAINER,
      "psql",
      "-U",
      "postgres",
      "-tAc",
      "select version from supabase_migrations.schema_migrations",
    ],
    { encoding: "utf8" },
  );
  return new Set(
    saida
      .split(/\r?\n/)
      .map((linha) => linha.trim())
      .filter(Boolean),
  );
}

/** Migração não pode ter controle de transação: a prova inteira roda dentro de uma só. */
function conferirMigracao(nome: string, sql: string): void {
  if (/^\s*(begin|commit|rollback)\s*;/im.test(sql) || /\bconcurrently\b/i.test(sql)) {
    throw new Error(`${nome}: tire begin/commit/rollback e "concurrently" da migração.`);
  }
}

const aplicadas = versoesAplicadas();
const pendentes = readdirSync(pastaMigracoes)
  .filter((arquivo) => arquivo.endsWith(".sql"))
  .sort()
  .filter((arquivo) => !aplicadas.has(arquivo.split("_")[0] ?? ""));

const sqlPendente = pendentes
  .map((arquivo) => {
    const sql = readFileSync(join(pastaMigracoes, arquivo), "utf8");
    conferirMigracao(arquivo, sql);
    return `-- migração pendente: ${arquivo}\n${sql}`;
  })
  .join("\n\n");

const pedidos = process.argv.slice(2);
const testes =
  pedidos.length > 0
    ? pedidos.map((caminho) => join(raiz, caminho))
    : readdirSync(pastaTestes)
        .filter((arquivo) => arquivo.endsWith(".test.sql"))
        .sort()
        .map((arquivo) => join(pastaTestes, arquivo));

rmSync(pastaProvas, { recursive: true, force: true });
mkdirSync(pastaProvas, { recursive: true });

for (const teste of testes) {
  const conteudo = readFileSync(teste, "utf8");
  if (!/^begin;/m.test(conteudo)) {
    throw new Error(
      `${basename(teste)}: o teste precisa abrir com "begin;" e fechar com "rollback;".`,
    );
  }
  // As migrações entram logo depois do begin do próprio teste, dentro da mesma transação.
  const prova = conteudo.replace(/^begin;/m, () => `begin;\n${sqlPendente}\n`);
  writeFileSync(join(pastaProvas, basename(teste)), prova);
}

console.log(
  `Migrações pendentes provadas em transação: ${pendentes.length ? pendentes.join(", ") : "nenhuma"}`,
);
const resultado = spawnSync("supabase", ["test", "db", "supabase/.provas"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: ambiente,
});
process.exit(resultado.status ?? 1);
