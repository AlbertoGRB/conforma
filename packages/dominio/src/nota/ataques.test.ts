import { describe, expect, it } from "vitest";
import { conferirAssinatura, lerNota, TAMANHO_MAXIMO } from "./index.ts";
import { lerAmostra } from "./amostras/ler-amostra.ts";

const BOM = String.fromCharCode(0xfeff);
const nota = lerAmostra("sinteticas", "nota-18300-correta.xml");
const recusadaPorDtd = { tipo: "fora_do_leiaute", motivo: "dtd_ou_entidade" };

function bilhaoDeRisadas(): string {
  const niveis = Array.from({ length: 9 }, (_, i) => {
    const anterior = i === 0 ? "ha" : `&l${i - 1};`.repeat(10);
    return `<!ENTITY l${i} "${anterior}">`;
  });
  return `<?xml version="1.0"?><!DOCTYPE lolz [${niveis.join("")}]><NFe xmlns="http://www.portalfiscal.inf.br/nfe">&l8;</NFe>`;
}

describe("ataques ao leitor", () => {
  it("recusa billion laughs sem expandir nada", () => {
    const inicio = performance.now();
    expect(lerNota(bilhaoDeRisadas())).toEqual(recusadaPorDtd);
    expect(conferirAssinatura(bilhaoDeRisadas())).toBe("invalida");
    expect(performance.now() - inicio).toBeLessThan(500);
  });

  it("recusa entidade externa", () => {
    const xxe = nota.replace(
      "<enviNFe",
      '<!DOCTYPE enviNFe [<!ENTITY segredo SYSTEM "file:///etc/passwd">]><enviNFe',
    );
    expect(lerNota(xxe)).toEqual(recusadaPorDtd);
    expect(lerNota(xxe.replace("DOCTYPE enviNFe [", "DOCTYPE enviNFe ["))).toEqual(recusadaPorDtd);
  });

  it("recusa entidade solta, sem DOCTYPE visível", () => {
    expect(lerNota(`<!ENTITY a "b">${nota}`)).toEqual(recusadaPorDtd);
  });

  it("recusa DOCTYPE escondido depois de comentário", () => {
    const escondido = nota.replace(
      "<enviNFe",
      "<!-- nota de teste --><!DOCTYPE enviNFe [<!ENTITY a 'b'>]><enviNFe",
    );
    expect(lerNota(escondido)).toEqual(recusadaPorDtd);
  });

  it("recusa DOCTYPE depois do BOM e em minúsculas", () => {
    const comBom = `${BOM}<?xml version="1.0"?><!doctype enviNFe SYSTEM "http://exemplo.invalido/x.dtd">${nota.slice(nota.indexOf("<enviNFe"))}`;
    expect(lerNota(comBom)).toEqual(recusadaPorDtd);
    expect(lerNota(new TextEncoder().encode(comBom))).toEqual(recusadaPorDtd);
  });

  it("recusa DOCTYPE em UTF-16", () => {
    const utf16 = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from(`<!DOCTYPE a [<!ENTITY b "c">]><a/>`, "utf16le"),
    ]);
    expect(lerNota(utf16)).toEqual(recusadaPorDtd);
  });

  it("recusa XML de 6 MB sem processar", () => {
    const grande = nota.replace("</enviNFe>", `<!--${"x".repeat(6 * 1024 * 1024)}--></enviNFe>`);
    const esperado = { tipo: "fora_do_leiaute", motivo: "arquivo_grande" };
    expect(lerNota(grande)).toEqual(esperado);
    expect(lerNota(Buffer.from(grande))).toEqual(esperado);
    expect(conferirAssinatura(grande)).toBe("invalida");
  });

  it("aceita XML logo abaixo de 5 MB", () => {
    const folga = TAMANHO_MAXIMO - Buffer.byteLength(nota) - 10;
    const quaseCheio = nota.replace("</enviNFe>", `${" ".repeat(folga)}</enviNFe>`);
    expect(Buffer.byteLength(quaseCheio)).toBeLessThanOrEqual(TAMANHO_MAXIMO);
    expect(lerNota(quaseCheio).tipo).toBe("nota");
  });

  it("não trava com aninhamento profundo de 4 MB", () => {
    const fundo = `<a xmlns="http://www.portalfiscal.inf.br/nfe">${"<a>".repeat(600_000)}${"</a>".repeat(600_000)}</a>`;
    const inicio = performance.now();
    expect(lerNota(fundo)).toEqual({ tipo: "fora_do_leiaute", motivo: "estrutura_profunda" });
    expect(conferirAssinatura(fundo)).toBe("invalida");
    expect(performance.now() - inicio).toBeLessThan(1500);
  });

  it("não confunde comentário com muitos < nem CDATA com aninhamento", () => {
    const comentario = nota.replace(
      "</enviNFe>",
      `<!--${"<a>".repeat(500)}--><![CDATA[${"<b>".repeat(500)}]]></enviNFe>`,
    );
    expect(lerNota(comentario).tipo).toBe("nota");
  });

  it("devolve só código fixo no motivo, nunca dado da nota", () => {
    const quebrada = nota.replace("<vNF>1250.00</vNF>", "<vNF>CPF 123.456.789-09</vNF>");
    const leitura = lerNota(quebrada);
    expect(leitura).toEqual({ tipo: "fora_do_leiaute", motivo: "valor_invalido" });
    expect(JSON.stringify(leitura)).not.toMatch(/123|CPF/);
  });
});
