import { describe, expect, it } from "vitest";
import { TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK } from "@/shared/contratos/v1-entrada";
import { juntarArquivos, problemaDoEnvio } from "./envio";

function arquivo(nome: string, tamanho = 10) {
  const f = new File(["x"], nome);
  Object.defineProperty(f, "size", { value: tamanho });
  return f;
}

describe("problemaDoEnvio", () => {
  it("libera .xml e .zip dentro do limite", () => {
    expect(problemaDoEnvio([arquivo("a.xml"), arquivo("b.ZIP")])).toBeNull();
  });

  it("recusa lista vazia, outro tipo, arquivo vazio e total acima de 20 MB", () => {
    expect(problemaDoEnvio([])).toMatch(/pelo menos um/);
    expect(problemaDoEnvio([arquivo("a.pdf")])).toMatch(/\.xml ou \.zip/);
    expect(problemaDoEnvio([arquivo("a.xml", 0)])).toMatch(/vazio/);
    expect(
      problemaDoEnvio([arquivo("a.zip", TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK), arquivo("b.xml", 1)]),
    ).toMatch(/20 MB/);
  });
});

describe("juntarArquivos", () => {
  it("não repete o mesmo arquivo escolhido duas vezes", () => {
    const a = arquivo("a.xml");
    expect(juntarArquivos([a], [a, arquivo("b.xml")]).map((f) => f.name)).toEqual([
      "a.xml",
      "b.xml",
    ]);
  });
});
