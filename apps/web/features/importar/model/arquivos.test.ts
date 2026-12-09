import { describe, expect, it } from "vitest";
import { ARQUIVOS_POR_LOTE, TAMANHO_MAXIMO_DO_LOTE } from "@/shared/contratos/v1-entrada";
import { conferirSelecao, tipoDoArquivo } from "./arquivos";

function arquivo(nome: string, tamanho = 10) {
  const f = new File(["x"], nome);
  Object.defineProperty(f, "size", { value: tamanho });
  return f;
}

describe("tipoDoArquivo", () => {
  it("vai pela extensão, sem ligar para maiúscula", () => {
    expect(tipoDoArquivo("notas.ZIP")).toBe("application/zip");
    expect(tipoDoArquivo("nfe-1.xml")).toBe("text/xml");
    expect(tipoDoArquivo("boleto.pdf")).toBeNull();
  });
});

describe("conferirSelecao", () => {
  it("aceita ZIP e XML e deixa de fora o resto e o arquivo vazio", () => {
    const r = conferirSelecao([
      arquivo("a.zip"),
      arquivo("b.xml"),
      arquivo("c.pdf"),
      arquivo("d.xml", 0),
    ]);
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.aceitos.map((a) => a.tipo)).toEqual(["application/zip", "text/xml"]);
  });

  it("recusa seleção sem nenhum ZIP ou XML", () => {
    expect(conferirSelecao([arquivo("c.pdf")])).toMatchObject({ ok: false });
    expect(conferirSelecao([])).toMatchObject({ ok: false });
  });

  it("recusa mais arquivos que o contrato aceita", () => {
    const muitos = Array.from({ length: ARQUIVOS_POR_LOTE + 1 }, (_, i) => arquivo(`n${i}.xml`));
    const r = conferirSelecao(muitos);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.erro).toContain("500 arquivos");
  });

  it("recusa o total acima do tamanho do contrato", () => {
    const r = conferirSelecao([arquivo("a.zip", TAMANHO_MAXIMO_DO_LOTE), arquivo("b.xml", 1)]);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.erro).toContain("100 MB");
  });
});
