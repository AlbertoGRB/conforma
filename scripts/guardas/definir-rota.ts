import ts from "typescript";
import { listarArquivos, type Violacao } from "./arquivos.ts";

const ROTA = /^apps\/web\/app\/(.+\/)?route\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const MODULO_OFICIAL = "@/server/definir-rota";
const METODOS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

const exportado = (no: ts.Node) =>
  ts.canHaveModifiers(no) &&
  (ts.getModifiers(no) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

function declaraDefinirRota(no: ts.Statement): boolean {
  if (ts.isFunctionDeclaration(no) || ts.isClassDeclaration(no))
    return no.name?.text === "definirRota";
  if (ts.isVariableStatement(no)) {
    return no.declarationList.declarations.some(
      (d) => ts.isIdentifier(d.name) && d.name.text === "definirRota",
    );
  }
  return false;
}

function importaDoModuloOficial(no: ts.ImportDeclaration): boolean {
  const ligacoes = no.importClause?.namedBindings;
  return (
    ts.isStringLiteral(no.moduleSpecifier) &&
    no.moduleSpecifier.text === MODULO_OFICIAL &&
    ligacoes !== undefined &&
    ts.isNamedImports(ligacoes) &&
    ligacoes.elements.some(
      (e) => e.name.text === "definirRota" && (e.propertyName ?? e.name).text === "definirRota",
    )
  );
}

/** Problemas de um route.ts: todo export é um método HTTP que nasce da definirRota oficial. */
export function problemasDaRota(codigo: string, nomeArquivo = "route.ts"): string[] {
  const fonte = ts.createSourceFile(nomeArquivo, codigo, ts.ScriptTarget.Latest, true);
  const problemas: string[] = [];
  let importada = false;
  for (const no of fonte.statements) {
    if (ts.isImportDeclaration(no)) {
      if (importaDoModuloOficial(no)) importada = true;
      continue;
    }
    if (ts.isExportDeclaration(no) || ts.isExportAssignment(no)) {
      problemas.push("export fora do padrão (reexportação ou export default)");
      continue;
    }
    if (!exportado(no)) {
      if (declaraDefinirRota(no)) problemas.push("definirRota declarada no próprio arquivo");
      continue;
    }
    if (!ts.isVariableStatement(no) || !(no.declarationList.flags & ts.NodeFlags.Const)) {
      problemas.push("export que não é `export const MÉTODO = definirRota(...)`");
      continue;
    }
    for (const d of no.declarationList.declarations) {
      const nome = ts.isIdentifier(d.name) ? d.name.text : "?";
      const chamada = d.initializer;
      const ok =
        METODOS.has(nome) &&
        chamada !== undefined &&
        ts.isCallExpression(chamada) &&
        ts.isIdentifier(chamada.expression) &&
        chamada.expression.text === "definirRota";
      if (!ok) problemas.push(`export ${nome} não nasce de definirRota`);
    }
  }
  if (!importada) problemas.push(`definirRota não é importada de "${MODULO_OFICIAL}"`);
  return problemas;
}

export function guardaDefinirRota(raiz: string): Violacao[] {
  const violacoes: Violacao[] = [];
  for (const arquivo of listarArquivos(raiz)) {
    if (!ROTA.test(arquivo.caminho)) continue;
    const problemas = problemasDaRota(arquivo.conteudo(), arquivo.caminho);
    if (problemas.length > 0) {
      violacoes.push({
        guarda: "definir_rota",
        arquivo: arquivo.caminho,
        motivo: problemas.join("; "),
      });
    }
  }
  return violacoes;
}
