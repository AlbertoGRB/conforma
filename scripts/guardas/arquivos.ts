import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

export type Violacao = { guarda: string; arquivo: string; motivo: string };

const PASTAS_IGNORADAS = new Set(["node_modules", ".git", ".next", "dist", "coverage"]);
export type ArquivoDeTexto = { caminho: string; conteudo: () => string };

/** Arquivo com byte nulo é binário (imagem, fonte) e fica de fora. */
function lerTexto(completo: string): string {
  const bruto = readFileSync(completo);
  return bruto.includes(0) ? "" : bruto.toString("utf8");
}

function percorrer(raiz: string, pasta: string): ArquivoDeTexto[] {
  const achados: ArquivoDeTexto[] = [];
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    const completo = join(pasta, entrada.name);
    if (entrada.isDirectory()) {
      if (!PASTAS_IGNORADAS.has(entrada.name)) achados.push(...percorrer(raiz, completo));
    } else if (entrada.isFile()) {
      achados.push({
        caminho: relative(raiz, completo).split(sep).join("/"),
        conteudo: () => lerTexto(completo),
      });
    }
  }
  return achados;
}

/**
 * Arquivo que o git ignora (o `.env.local` de cada pessoa) nunca chega ao repositório, então fica fora.
 * O `check-ignore` não marca arquivo rastreado; fora de um repositório git, nada é pulado.
 */
function ignoradosPeloGit(raiz: string, caminhos: string[]): Set<string> {
  if (caminhos.length === 0) return new Set();
  try {
    const saida = execFileSync("git", ["-C", raiz, "check-ignore", "-z", "--stdin"], {
      input: caminhos.join("\0"),
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
    });
    return new Set(saida.split("\0").filter(Boolean));
  } catch (erro) {
    // Saída 1 quer dizer "nenhum ignorado"; 128, fora de um repositório git.
    const { status, stdout } = erro as { status?: number; stdout?: string };
    if (status === 1 || status === 128) return new Set();
    if (stdout) return new Set(stdout.split("\0").filter(Boolean));
    throw erro;
  }
}

/** Lista os arquivos sob `raiz` que podem ir para o repositório, de qualquer extensão, com barras "/". */
export function listarArquivos(raiz: string): ArquivoDeTexto[] {
  const todos = percorrer(raiz, raiz);
  const ignorados = ignoradosPeloGit(
    raiz,
    todos.map((a) => a.caminho),
  );
  return todos.filter((a) => !ignorados.has(a.caminho));
}

/** Aceita "pasta/**" (prefixo), "*.md" (extensão) ou o caminho exato. */
export function casa(caminho: string, padrao: string): boolean {
  if (padrao.endsWith("/**")) return caminho.startsWith(padrao.slice(0, -2));
  if (padrao.startsWith("*.")) return caminho.endsWith(padrao.slice(1));
  return caminho === padrao;
}

/** Procura um nome de variável fora dos lugares permitidos. */
export function guardaDeNomeSecreto(
  guarda: string,
  raiz: string,
  nomes: RegExp,
  permitidos: string[],
): Violacao[] {
  const violacoes: Violacao[] = [];
  for (const arquivo of listarArquivos(raiz)) {
    if (permitidos.some((padrao) => casa(arquivo.caminho, padrao))) continue;
    if (nomes.test(arquivo.conteudo())) {
      violacoes.push({
        guarda,
        arquivo: arquivo.caminho,
        motivo: `${guarda} fora do lugar permitido`,
      });
    }
  }
  return violacoes;
}
