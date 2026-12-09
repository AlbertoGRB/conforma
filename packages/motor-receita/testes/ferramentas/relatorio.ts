// Relatório de diferenças entre o golden de duas versões do mesmo motor: casos, campos e centavos.
// Uso: node testes/ferramentas/relatorio.ts <motor> <versao-antiga> <versao-nova> [arquivo.md]
// A vigia roda depois de `golden:gerar` contra os motores novos e põe o texto no corpo do PR.
import { writeFileSync } from "node:fs";
import { basename } from "node:path";
import type { NomeMotor } from "@conforma/dominio/motor";
import { RAIZ_GOLDEN, lerGolden, listarGolden } from "./golden.ts";

export interface Diferenca {
  campo: string;
  antes: string;
  depois: string;
  centavos?: number;
}

export interface CasoMudado {
  caso: string;
  diferencas: Diferenca[];
}

export interface Relatorio {
  motor: NomeMotor;
  versaoAntiga: string;
  versaoNova: string;
  comparados: number;
  mudados: CasoMudado[];
  somenteAntes: string[];
  somenteDepois: string[];
}

const AUSENTE = "(ausente)";

// Números do golden são texto original (JSON.rawJSON, protótipo nulo); aqui viram texto.
function textoDe(valor: unknown): string {
  if (valor !== null && typeof valor === "object" && Object.getPrototypeOf(valor) === null) {
    return String((valor as { rawJSON: string }).rawJSON);
  }
  return typeof valor === "string" ? valor : JSON.stringify(valor);
}

function achatar(valor: unknown, caminho: string, saida: Map<string, string>): void {
  const ehTexto =
    valor !== null && typeof valor === "object" && Object.getPrototypeOf(valor) === null;
  if (Array.isArray(valor)) {
    if (valor.length === 0) saida.set(caminho, "[]");
    valor.forEach((v, i) => achatar(v, `${caminho}.${i}`, saida));
  } else if (valor !== null && typeof valor === "object" && !ehTexto) {
    const entradas = Object.entries(valor);
    if (entradas.length === 0) saida.set(caminho, "{}");
    for (const [k, v] of entradas) achatar(v, `${caminho}.${k}`, saida);
  } else {
    saida.set(caminho, textoDe(valor));
  }
}

function emCentavos(texto: string): bigint | undefined {
  const m = /^(-?)(\d+)\.(\d{2})$/.exec(texto);
  if (!m) return undefined;
  const n = BigInt(`${m[2]}${m[3]}`);
  return m[1] === "-" ? -n : n;
}

function diferencaDe(campo: string, antes: string, depois: string): Diferenca {
  const a = emCentavos(antes);
  const d = emCentavos(depois);
  const base: Diferenca = { campo, antes, depois };
  return a !== undefined && d !== undefined ? { ...base, centavos: Number(d - a) } : base;
}

function campos(arquivo: string): Map<string, string> {
  const g = lerGolden(arquivo);
  const mapa = new Map<string, string>();
  mapa.set("status", String(g.status));
  achatar(g.resposta, "resposta", mapa);
  return mapa;
}

export function compararGoldens(
  motor: NomeMotor,
  versaoAntiga: string,
  versaoNova: string,
  raiz: string = RAIZ_GOLDEN,
): Relatorio {
  const antes = new Map(listarGolden(motor, versaoAntiga, raiz).map((a) => [basename(a), a]));
  const depois = new Map(listarGolden(motor, versaoNova, raiz).map((a) => [basename(a), a]));
  for (const [versao, lista] of [
    [versaoAntiga, antes],
    [versaoNova, depois],
  ] as const) {
    if (lista.size === 0) throw new Error(`Sem golden de ${motor} na versão ${versao}.`);
  }
  const nome = (arquivo: string) => arquivo.replace(/\.golden$/, "");
  const mudados: CasoMudado[] = [];
  let comparados = 0;
  for (const [arquivo, caminhoAntes] of antes) {
    const caminhoDepois = depois.get(arquivo);
    if (!caminhoDepois) continue;
    comparados++;
    const a = campos(caminhoAntes);
    const d = campos(caminhoDepois);
    const diferencas: Diferenca[] = [];
    for (const campo of [...new Set([...a.keys(), ...d.keys()])].sort()) {
      const va = a.get(campo) ?? AUSENTE;
      const vd = d.get(campo) ?? AUSENTE;
      if (va !== vd) diferencas.push(diferencaDe(campo, va, vd));
    }
    if (diferencas.length > 0) mudados.push({ caso: nome(arquivo), diferencas });
  }
  return {
    motor,
    versaoAntiga,
    versaoNova,
    comparados,
    mudados,
    somenteAntes: [...antes.keys()].filter((k) => !depois.has(k)).map(nome),
    somenteDepois: [...depois.keys()].filter((k) => !antes.has(k)).map(nome),
  };
}

const LIMITE_CAMPOS_POR_CASO = 15;

function rotuloCentavos(c: number): string {
  return `${c > 0 ? "+" : ""}${c} centavos`;
}

export function formatarRelatorio(r: Relatorio): string {
  const linhas = [
    `Diferenças do golden de ${r.motor}: ${r.versaoAntiga} para ${r.versaoNova} (${r.comparados} casos comparados).`,
    "",
  ];
  const n = r.mudados.length;
  const semMudanca = n === 0 && r.somenteAntes.length === 0 && r.somenteDepois.length === 0;
  if (n > 0) linhas.push(`${n} ${n === 1 ? "caso mudou" : "casos mudaram"}.`, "");
  else if (semMudanca) linhas.push("0 casos mudaram.", "");
  else linhas.push("Nenhum caso comparado mudou, mas há casos sumidos ou novos.", "");
  for (const c of r.mudados) {
    linhas.push(`- ${c.caso}`);
    for (const d of c.diferencas.slice(0, LIMITE_CAMPOS_POR_CASO)) {
      const extra = d.centavos === undefined ? "" : ` (${rotuloCentavos(d.centavos)})`;
      linhas.push(`  - ${d.campo}: ${d.antes} -> ${d.depois}${extra}`);
    }
    const resto = c.diferencas.length - LIMITE_CAMPOS_POR_CASO;
    if (resto > 0) linhas.push(`  - e mais ${resto} campos`);
  }
  if (r.somenteAntes.length > 0) {
    linhas.push("", `Casos que existiam na ${r.versaoAntiga} e sumiram:`);
    for (const c of r.somenteAntes) linhas.push(`- ${c}`);
  }
  if (r.somenteDepois.length > 0) {
    linhas.push("", `Casos novos na ${r.versaoNova}:`);
    for (const c of r.somenteDepois) linhas.push(`- ${c}`);
  }
  if (semMudanca) linhas.push("O golden da versão nova é idêntico ao da fixada.");
  return `${linhas.join("\n")}\n`;
}

if (import.meta.main) {
  const [motor, antiga, nova, saida] = process.argv.slice(2);
  if (!motor || !antiga || !nova) {
    console.error("Uso: relatorio.ts <motor> <versao-antiga> <versao-nova> [arquivo.md]");
    process.exit(2);
  }
  const texto = formatarRelatorio(compararGoldens(motor as NomeMotor, antiga, nova));
  if (saida) writeFileSync(saida, texto);
  else process.stdout.write(texto);
}
