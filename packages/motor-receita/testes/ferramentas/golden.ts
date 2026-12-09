import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { NomeMotor } from "@conforma/dominio/motor";
import { serializarEntrada } from "../../src/json-sem-perda.ts";
import { mensagemDeXml } from "../../src/mensagem-motor.ts";
import type { Caso } from "./corpus.ts";

export const RAIZ_GOLDEN = join(import.meta.dirname, "..", "golden");

export interface UrlsMotores {
  regimeUrl: string;
  simplesUrl: string;
}

export interface Golden {
  caso: string;
  motor: NomeMotor;
  versao: string;
  metodo: string;
  rota: string;
  status: number;
  resposta: unknown;
}

// Números do motor voltam como o texto original (JSON.rawJSON), sem passar por double.
export function lerComTextoOriginal(texto: string): unknown {
  return JSON.parse(texto, (_chave, valor: unknown, contexto?: { source?: string }) =>
    typeof valor === "number" && contexto?.source !== undefined
      ? JSON.rawJSON(contexto.source)
      : valor,
  );
}

function ehTextoOriginal(valor: object): boolean {
  return Object.getPrototypeOf(valor) === null;
}

// Campos que mudam a cada chamada ou de ambiente para ambiente: data e hora, host das URLs.
export function normalizar(valor: unknown, chave = ""): unknown {
  if (typeof valor === "string") {
    if (chave === "timestamp") return "<data-hora>";
    return valor.replace(/^https?:\/\/[^/]+/, "http://motor");
  }
  if (Array.isArray(valor)) {
    const itens = valor.map((v) => normalizar(v));
    // A ordem dos erros de validação do motor varia entre chamadas.
    return chave === "errors" || chave === "erros"
      ? itens.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
      : itens;
  }
  if (valor !== null && typeof valor === "object" && !ehTextoOriginal(valor)) {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, normalizar(v, k)]));
  }
  return valor;
}

// Respostas de erro de XML podem trazer o valor recusado: o golden guarda a mensagem limpa.
function limparXml(resposta: unknown): unknown {
  if (resposta !== null && typeof resposta === "object" && !Array.isArray(resposta)) {
    const r = resposta as Record<string, unknown>;
    if (typeof r.detail === "string") return { ...r, detail: mensagemDeXml(r.detail) };
  }
  return resposta;
}

export function corpoDaChamada(caso: Caso): string {
  if (caso.tipo.includes("xml")) return caso.corpo as string;
  if (caso.corpoBruto !== undefined) return caso.corpoBruto;
  return serializarEntrada(caso.corpo, caso.motor === "simples-nacional" ? "texto" : "numero");
}

// Chamada direta, sem o adaptador: é a referência da fidelidade.
export async function chamarDireto(
  urls: UrlsMotores,
  caso: Caso,
): Promise<{ status: number; texto: string }> {
  const origem = caso.motor === "regime-regular" ? urls.regimeUrl : urls.simplesUrl;
  const r = await fetch(`${origem}/api/calculadora${caso.rota}`, {
    method: caso.metodo,
    headers: caso.metodo === "POST" ? { "content-type": caso.tipo } : {},
    ...(caso.metodo === "POST" ? { body: corpoDaChamada(caso) } : {}),
    signal: AbortSignal.timeout(30_000),
  });
  return { status: r.status, texto: await r.text() };
}

export function montarGolden(
  caso: Caso,
  versao: string,
  direto: { status: number; texto: string },
): Golden {
  let resposta: unknown;
  try {
    resposta = normalizar(lerComTextoOriginal(direto.texto));
  } catch {
    resposta = { texto: direto.texto.slice(0, 200) };
  }
  if (caso.rota.startsWith("/xml/validate")) resposta = limparXml(resposta);
  return {
    caso: caso.id,
    motor: caso.motor,
    versao,
    metodo: caso.metodo,
    rota: caso.rota,
    status: direto.status,
    resposta,
  };
}

export function caminhoGolden(motor: NomeMotor, versao: string, id: string): string {
  return join(RAIZ_GOLDEN, motor, versao, `${id}.golden`);
}

export function gravarGolden(g: Golden): void {
  const arquivo = caminhoGolden(g.motor, g.versao, g.caso);
  mkdirSync(join(arquivo, ".."), { recursive: true });
  writeFileSync(arquivo, `${JSON.stringify(g, null, 2)}\n`);
}

export function lerGolden(arquivo: string): Golden {
  const g = lerComTextoOriginal(readFileSync(arquivo, "utf8")) as Golden;
  // O status não é dinheiro: volta como número.
  return { ...g, status: Number(JSON.stringify(g.status)) };
}

export function listarGolden(
  motor: NomeMotor,
  versao: string,
  raiz: string = RAIZ_GOLDEN,
): string[] {
  const dir = join(raiz, motor, versao);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".golden"))
    .sort()
    .map((f) => join(dir, f));
}

export function versoesGolden(motor: NomeMotor): string[] {
  const dir = join(RAIZ_GOLDEN, motor);
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}
