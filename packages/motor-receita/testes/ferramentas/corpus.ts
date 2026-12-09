import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { NomeMotor } from "@conforma/dominio/motor";
import { lerJson } from "../../src/json-sem-perda.ts";

export interface Caso {
  id: string;
  grupo: "oficiais" | "prova" | "simples";
  motor: NomeMotor;
  metodo: "GET" | "POST";
  rota: string; // relativa a /api/calculadora
  tipo: string;
  corpo: unknown; // dinheiro em texto (leitura sem perda)
  corpoBruto?: string; // texto exato do arquivo, para a chamada direta
  esperado?: { status: number; estado?: string; codigo?: string };
}

export const RAIZ_CORPUS = join(import.meta.dirname, "..", "corpus");

function listar(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? listar(join(dir, e.name)) : [join(dir, e.name)]))
    .sort();
}

function slug(texto: string): string {
  return texto
    .replace(/\.(json|xml|entrada)$/, "")
    .split(sep)
    .join("__")
    .replace(/[^A-Za-z0-9_.-]+/g, "-");
}

function lerCasosAgrupados(grupo: "prova" | "simples"): Caso[] {
  const base = join(RAIZ_CORPUS, grupo);
  return listar(base)
    .filter((f) => f.endsWith(".entrada"))
    .map((arquivo) => {
      const j = lerJson(readFileSync(arquivo, "utf8")) as {
        metodo: "GET" | "POST";
        rota: string;
        tipo: string;
        corpo: unknown;
        esperado?: Caso["esperado"];
      };
      const caso: Caso = {
        id: `${grupo}__${slug(relative(base, arquivo))}`,
        grupo,
        motor: grupo === "simples" ? "simples-nacional" : "regime-regular",
        metodo: j.metodo,
        rota: j.rota,
        tipo: j.tipo,
        corpo: j.corpo,
      };
      if (j.esperado) caso.esperado = j.esperado;
      return caso;
    });
}

// Entradas oficiais: lidas do código da Receita no commit fixado, nunca copiadas.
export function carregarOficiais(dir: string): Caso[] {
  const casos: Caso[] = [];
  for (const arquivo of listar(dir)) {
    const id = `oficiais__${slug(relative(dir, arquivo))}`;
    const texto = readFileSync(arquivo, "utf8");
    if (arquivo.endsWith(".xml")) {
      const nome = arquivo.split(sep).pop();
      const tipo = nome === "nfe.xml" ? "nfe" : nome === "nfce.xml" ? "nfce" : undefined;
      if (!tipo) continue;
      casos.push({
        id,
        grupo: "oficiais",
        motor: "regime-regular",
        metodo: "POST",
        rota: `/xml/validate?tipo=${tipo}&subtipo=nota`,
        tipo: "application/xml",
        corpo: texto,
      });
      continue;
    }
    if (!arquivo.endsWith(".json")) continue;
    const json = lerJson(texto) as Record<string, unknown> | unknown[];
    if (Array.isArray(json)) continue;
    let rota: string | undefined;
    if (Array.isArray(json.itens)) rota = "/observabilidade/regime-geral";
    else if (json.tipoDocumento !== undefined) rota = "/base-calculo/base-calculo-unificada";
    else if (json.opSimpNac !== undefined) rota = "/base-calculo/base-calculo-unificada-nfse";
    // Fora do escopo: pedágio (sem método na porta) e saídas esperadas dos testes oficiais.
    if (!rota) continue;
    casos.push({
      id,
      grupo: "oficiais",
      motor: "regime-regular",
      metodo: "POST",
      rota,
      tipo: "application/json",
      corpo: json,
      corpoBruto: texto,
    });
  }
  return casos;
}

export function carregarCorpus(oficiaisDir?: string): Caso[] {
  const casos = [...lerCasosAgrupados("prova"), ...lerCasosAgrupados("simples")];
  if (oficiaisDir) casos.push(...carregarOficiais(oficiaisDir));
  return casos;
}
