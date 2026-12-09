import { createHash } from "node:crypto";
import type { EntradaDaAnalise } from "./tipos.ts";

function canonico(valor: unknown): string {
  if (valor === null || typeof valor !== "object") return JSON.stringify(valor ?? null);
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(",")}]`;
  const partes: string[] = [];
  for (const chave of Object.keys(valor).sort()) {
    const v = (valor as Record<string, unknown>)[chave];
    if (v !== undefined) partes.push(`${JSON.stringify(chave)}:${canonico(v)}`);
  }
  return `{${partes.join(",")}}`;
}

/**
 * SHA-256 (hex) do JSON canônico do que vai ao motor, mais a versão do leitor. Fora ficam o nome do
 * emitente, a descrição dos itens e a chave: mudar texto sem efeito no cálculo não gera análise nova.
 */
export function entradaHash(e: EntradaDaAnalise): string {
  const nota: Record<string, unknown> = { ...e.nota };
  delete nota.chave;
  const emitente: Record<string, unknown> = { ...e.nota.emitente };
  delete emitente.razaoSocial;
  nota.emitente = emitente;
  nota.itens = e.nota.itens.map((item) => {
    const copia: Record<string, unknown> = { ...item };
    delete copia.descricao;
    return copia;
  });
  const conteudo = canonico({
    versaoLeitor: e.nota.versaoLeitor,
    nota,
    simples: e.simples,
    referencia: e.referencia,
    referencia2027: e.referencia2027,
  });
  return createHash("sha256").update(conteudo).digest("hex");
}
