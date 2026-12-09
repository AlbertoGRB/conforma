import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RAIZ_GOLDEN, versoesGolden } from "./ferramentas/golden.ts";
import { compararGoldens, formatarRelatorio } from "./ferramentas/relatorio.ts";

let raiz: string;

beforeEach(() => {
  raiz = mkdtempSync(join(tmpdir(), "relatorio-golden-"));
});
afterEach(() => {
  rmSync(raiz, { recursive: true, force: true });
});

// Escreve o texto da resposta como está: o dinheiro do golden é número JSON, sem aspas.
function gravar(versao: string, caso: string, status: number, resposta: string) {
  const dir = join(raiz, "simples-nacional", versao);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${caso}.golden`),
    `{"caso":"${caso}","motor":"simples-nacional","versao":"${versao}","metodo":"POST","rota":"/x","status":${status},"resposta":${resposta}}\n`,
  );
}

const resposta = (cbs: string, bc = "950.00") =>
  `{"total":{"vCBSSNtot":${cbs},"vBC":${bc}},"objetos":[{"nObj":1,"estadoItem":"CALCULADO"}]}`;

describe("relatório de diferenças entre goldens", () => {
  it("golden igual dá '0 casos mudaram'", () => {
    for (const versao of ["1.0.2", "1.0.3"]) {
      gravar(versao, "c1", 200, resposta("26.12"));
      gravar(versao, "c2", 200, resposta("10.00"));
    }
    const r = compararGoldens("simples-nacional", "1.0.2", "1.0.3", raiz);
    expect(r.comparados).toBe(2);
    expect(r.mudados).toEqual([]);
    expect(formatarRelatorio(r)).toContain("0 casos mudaram");
  });

  it("golden alterado aponta o caso, o campo e a diferença em centavos", () => {
    gravar("1.0.2", "c1", 200, resposta("26.12"));
    gravar("1.0.3", "c1", 200, resposta("26.15"));
    gravar("1.0.2", "c2", 200, resposta("10.00"));
    gravar("1.0.3", "c2", 200, resposta("10.00"));
    const r = compararGoldens("simples-nacional", "1.0.2", "1.0.3", raiz);
    expect(r.mudados).toHaveLength(1);
    expect(r.mudados[0]).toMatchObject({ caso: "c1" });
    expect(r.mudados[0]?.diferencas).toEqual([
      { campo: "resposta.total.vCBSSNtot", antes: "26.12", depois: "26.15", centavos: 3 },
    ]);
    const texto = formatarRelatorio(r);
    expect(texto).toContain("1 caso mudou");
    expect(texto).toContain("c1");
    expect(texto).toContain("resposta.total.vCBSSNtot");
    expect(texto).toContain("+3 centavos");
    expect(texto).not.toContain("c2");
  });

  it("centavos negativos e campo que não é dinheiro", () => {
    gravar("1.0.2", "c1", 200, resposta("26.12"));
    gravar("1.0.3", "c1", 200, resposta("26.00").replace("CALCULADO", "NAO_CALCULADO"));
    const r = compararGoldens("simples-nacional", "1.0.2", "1.0.3", raiz);
    const campos = r.mudados[0]?.diferencas ?? [];
    expect(campos.find((d) => d.campo.endsWith("vCBSSNtot"))?.centavos).toBe(-12);
    const estado = campos.find((d) => d.campo.endsWith("estadoItem"));
    expect(estado).toMatchObject({ antes: "CALCULADO", depois: "NAO_CALCULADO" });
    expect(estado?.centavos).toBeUndefined();
  });

  it("status diferente, campo que some e campo novo aparecem", () => {
    gravar("1.0.2", "c1", 200, `{"a":1,"b":2}`);
    gravar("1.0.3", "c1", 422, `{"a":1,"c":3}`);
    const r = compararGoldens("simples-nacional", "1.0.2", "1.0.3", raiz);
    const campos = r.mudados[0]?.diferencas.map((d) => d.campo).sort();
    expect(campos).toEqual(["resposta.b", "resposta.c", "status"]);
  });

  it("caso que existia e sumiu, ou que nasceu, é apontado", () => {
    gravar("1.0.2", "antigo", 200, resposta("1.00"));
    gravar("1.0.3", "novo", 200, resposta("1.00"));
    const r = compararGoldens("simples-nacional", "1.0.2", "1.0.3", raiz);
    expect(r.somenteAntes).toEqual(["antigo"]);
    expect(r.somenteDepois).toEqual(["novo"]);
    const texto = formatarRelatorio(r);
    expect(texto).toContain("antigo");
    expect(texto).toContain("novo");
    expect(texto).not.toContain("0 casos mudaram");
  });

  it("o golden gravado da versão fixada, comparado com ele mesmo, dá 0 mudanças", () => {
    const versao = versoesGolden("simples-nacional")[0];
    if (!versao) throw new Error("sem golden do Simples");
    const r = compararGoldens("simples-nacional", versao, versao, RAIZ_GOLDEN);
    expect(r.comparados).toBeGreaterThan(0);
    expect(formatarRelatorio(r)).toContain("0 casos mudaram");
  });

  it("recusa versão sem golden: relatório vazio por falta de pasta seria mentira", () => {
    gravar("1.0.2", "c1", 200, resposta("1.00"));
    expect(() => compararGoldens("simples-nacional", "1.0.2", "9.9.9", raiz)).toThrow(/9\.9\.9/);
  });
});
