import { describe, expect, it } from "vitest";
import {
  ARQUIVOS_DA_EXPORTACAO,
  CABECALHO_DE_AVISOS,
  CABECALHO_DE_CLIENTES,
  CABECALHO_DE_NOTAS,
  CABECALHO_DE_PENDENCIAS,
  FIM_DE_LINHA,
  INICIO_DO_CSV,
  celulaDeTexto,
  formatarCentavos,
  formatarChaveDeAcesso,
  formatarDataDoCsv,
  formatarDataEHoraDoCsv,
  formatarNumero,
  leiaMe,
  linhaCsv,
  linhaDeAviso,
  linhaDeCliente,
  linhaDeNota,
  linhaDePendencia,
  mascararCpf,
  numero,
} from "./index.ts";

describe("proteção contra fórmula", () => {
  it.each(["=1+1", "+1", "-1+1", "@SOMA(A1)", "\tcalc", "\rcalc"])(
    "põe apóstrofo em célula de texto que começa com %j",
    (texto) => {
      expect(celulaDeTexto(texto)).toContain(`'${texto}`);
    },
  );

  it("não mexe em texto comum nem em texto com o gatilho no meio", () => {
    expect(celulaDeTexto("Padaria Ltda")).toBe("Padaria Ltda");
    expect(celulaDeTexto("a=b")).toBe("a=b");
    expect(celulaDeTexto("")).toBe("");
  });

  it("célula vazia ou nula sai vazia", () => {
    expect(linhaCsv([null, "x"])).toBe(`;x${FIM_DE_LINHA}`);
  });

  it("número que o sistema formatou não ganha apóstrofo", () => {
    expect(linhaCsv([numero("-12,50"), numero("0")])).toBe(`-12,50;0${FIM_DE_LINHA}`);
  });

  it("o apóstrofo vem antes das aspas quando a célula também precisa de aspas", () => {
    expect(linhaCsv(["=A1;B1"])).toBe(`"'=A1;B1"${FIM_DE_LINHA}`);
  });
});

describe("aspas e separador", () => {
  it("campo com ponto e vírgula vai entre aspas", () => {
    expect(linhaCsv(["a;b", "c"])).toBe(`"a;b";c${FIM_DE_LINHA}`);
  });

  it("aspas são dobradas", () => {
    expect(linhaCsv(['diz "oi"'])).toBe(`"diz ""oi"""${FIM_DE_LINHA}`);
  });

  it("quebra de linha obriga as aspas", () => {
    expect(linhaCsv(["a\nb"])).toBe(`"a\nb"${FIM_DE_LINHA}`);
    expect(linhaCsv(["a\r\nb"])).toBe(`"a\r\nb"${FIM_DE_LINHA}`);
  });

  it("separa por ponto e vírgula e termina em CRLF, com BOM só no começo do arquivo", () => {
    expect(linhaCsv(["a", "b", "c"])).toBe("a;b;c\r\n");
    expect(INICIO_DO_CSV).toBe("﻿");
    expect(FIM_DE_LINHA).toBe("\r\n");
  });
});

describe("máscara de CPF", () => {
  it("troca CPF com e sem pontuação, no fim ou no meio do texto", () => {
    expect(mascararCpf("JOAO DA SILVA 123.456.789-09")).toBe("JOAO DA SILVA ***.***.***-**");
    expect(mascararCpf("JOAO DA SILVA 12345678909")).toBe("JOAO DA SILVA ***.***.***-**");
    expect(mascararCpf("12345678909 JOAO")).toBe("***.***.***-** JOAO");
    expect(mascararCpf("MARIA 123.456.78909")).toBe("MARIA ***.***.***-**");
  });

  it("não toca em CNPJ, com ou sem pontuação, nem em número comum", () => {
    expect(mascararCpf("12345678000190")).toBe("12345678000190");
    expect(mascararCpf("12.345.678/0001-90")).toBe("12.345.678/0001-90");
    expect(mascararCpf("Loja 24 horas 2026")).toBe("Loja 24 horas 2026");
    expect(mascararCpf("123456789012")).toBe("123456789012");
  });
});

describe("número e datas", () => {
  it("decimal vira vírgula decimal, sem separador de milhar", () => {
    expect(formatarNumero("1234.56")).toBe("1234,56");
    expect(formatarNumero("1000000.10")).toBe("1000000,10");
    expect(formatarNumero("250")).toBe("250");
    expect(formatarNumero("-0.5")).toBe("-0,5");
  });

  it("recusa o que não é decimal em vez de escrever lixo na planilha", () => {
    expect(() => formatarNumero("1.234,56")).toThrow();
    expect(() => formatarNumero("abc")).toThrow();
  });

  it("centavos viram reais com duas casas", () => {
    expect(formatarCentavos(123456)).toBe("1234,56");
    expect(formatarCentavos("5")).toBe("0,05");
    expect(formatarCentavos(-250)).toBe("-2,50");
    expect(formatarCentavos(0)).toBe("0,00");
    expect(formatarCentavos(9007199254740993n)).toBe("90071992547409,93");
  });

  it("data pura passa direto e instante vira data de Brasília", () => {
    expect(formatarDataDoCsv("2026-10-05")).toBe("05/10/2026");
    expect(formatarDataDoCsv("2026-10-06T01:30:00Z")).toBe("05/10/2026");
  });

  it("data com hora é dd/MM/yyyy HH:mm no horário de Brasília", () => {
    expect(formatarDataEHoraDoCsv("2026-10-06T01:30:00Z")).toBe("05/10/2026 22:30");
    expect(formatarDataEHoraDoCsv("2026-12-03T15:05:00+00:00")).toBe("03/12/2026 12:05");
  });

  it("a chave de acesso sai em grupos de 4 para o Excel não virar notação científica", () => {
    const chave = "35261012345678000190550010000001231000001230";
    expect(formatarChaveDeAcesso(chave)).toBe(
      "3526 1012 3456 7800 0190 5500 1000 0001 2310 0000 1230",
    );
    expect(formatarChaveDeAcesso("abc")).toBe("abc");
  });
});

describe("linhas das planilhas", () => {
  it("clientes: razão social e nome fantasia saem sem CPF", () => {
    const linha = linhaDeCliente({
      cnpj: "12345678000190",
      razaoSocial: "JOSE DA SILVA 123.456.789-09",
      nomeFantasia: "Zé 12345678909",
      regime: "mei",
      uf: "SP",
      municipioIbge: "3550308",
      situacao: "ativo",
      criadoEm: "2026-01-02T10:00:00Z",
    });
    expect(linha).not.toContain("123.456.789-09");
    expect(linha).not.toContain("12345678909");
    expect(linha).toContain("12.345.678/0001-90");
    expect(linha).toContain("***.***.***-**");
    expect(linha.endsWith(FIM_DE_LINHA)).toBe(true);
    expect(linha.split(";")).toHaveLength(CABECALHO_DE_CLIENTES.length);
  });

  it("notas: valor com vírgula, data de Brasília e versões", () => {
    const linha = linhaDeNota({
      chave: "35261012345678000190550010000001231000001230",
      modelo: "nfe",
      numero: "123",
      serie: "1",
      emitidaEm: "2026-10-06T01:30:00Z",
      cnpjEmitente: "12345678000190",
      cnpjCliente: "98765432000110",
      valorTotal: "1234.56",
      situacaoDaNota: "lida",
      resultadoDaAnalise: "com_pendencia",
      simulada: false,
      pendenciasAbertas: 2,
      versaoDoMotor: "m1",
      versaoDaBase: "1.0.0",
    });
    const campos = linha.trimEnd().split(";");
    expect(campos).toHaveLength(CABECALHO_DE_NOTAS.length);
    expect(campos).toContain("1234,56");
    expect(campos).toContain("05/10/2026");
    expect(campos).toContain("NF-e");
    expect(campos).toContain("com pendência");
    expect(campos).toContain("m1");
    expect(campos).toContain("1.0.0");
  });

  it("notas: nota sem análise não finge que foi conferida", () => {
    const campos = linhaDeNota({
      chave: "35261012345678000190550010000001231000001230",
      modelo: "nfse",
      numero: "9",
      serie: null,
      emitidaEm: "2026-10-05",
      cnpjEmitente: null,
      cnpjCliente: "98765432000110",
      valorTotal: "10",
      situacaoDaNota: "recebida",
      resultadoDaAnalise: null,
      simulada: null,
      pendenciasAbertas: null,
      versaoDoMotor: null,
      versaoDaBase: null,
    })
      .trimEnd()
      .split(";");
    expect(campos).toContain("sem análise");
  });

  it("notas: texto que parece fórmula ganha apóstrofo", () => {
    const linha = linhaDeNota({
      chave: "35261012345678000190550010000001231000001230",
      modelo: "nfe",
      numero: "=1+1",
      serie: "@x",
      emitidaEm: "2026-10-05",
      cnpjEmitente: null,
      cnpjCliente: "98765432000110",
      valorTotal: "10",
      situacaoDaNota: "lida",
      resultadoDaAnalise: "conforme",
      simulada: false,
      pendenciasAbertas: 0,
      versaoDoMotor: "-m",
      versaoDaBase: "1",
    });
    expect(linha).toContain("'=1+1");
    expect(linha).toContain("'@x");
    expect(linha).toContain("'-m");
  });

  it("pendências: corrigida vira resolvida e o impacto vem em reais", () => {
    const linha = linhaDePendencia({
      chaveDaNota: "35261012345678000190550010000001231000001230",
      cnpjCliente: "98765432000110",
      causa: "base_diferente",
      severidade: "corrigir",
      item: 2,
      campo: "vBC",
      impactoCentavos: 12345,
      simulada: false,
      situacao: "corrigida",
      detectadaEm: "2026-11-01T12:00:00Z",
      baixadaEm: "2026-11-02T15:00:00Z",
    });
    const campos = linha.trimEnd().split(";");
    expect(campos).toHaveLength(CABECALHO_DE_PENDENCIAS.length);
    expect(campos).toContain("resolvida");
    expect(campos).toContain("123,45");
    expect(campos).toContain("01/11/2026 09:00");
    expect(campos).toContain("02/11/2026 12:00");
  });

  it("pendências: sem impacto nem baixa ficam vazios", () => {
    const campos = linhaDePendencia({
      chaveDaNota: "35261012345678000190550010000001231000001230",
      cnpjCliente: "98765432000110",
      causa: "x",
      severidade: "revisar",
      item: 0,
      campo: "",
      impactoCentavos: null,
      simulada: true,
      situacao: "aberta",
      detectadaEm: "2026-11-01T12:00:00Z",
      baixadaEm: null,
    })
      .trimEnd()
      .split(";");
    expect(campos).toContain("aberta");
    expect(campos.at(-1)).toBe("");
  });

  it("avisos: só cliente, canal, situação e datas, nunca texto", () => {
    expect(CABECALHO_DE_AVISOS.join(";")).not.toMatch(/assunto|texto|mensagem/i);
    const linha = linhaDeAviso({
      cnpjCliente: "98765432000110",
      canal: "whatsapp",
      situacao: "enfileirado",
      criadoEm: "2026-11-03T13:00:00Z",
      enfileiradoEm: "2026-11-03T13:01:00Z",
    });
    expect(linha.trimEnd().split(";")).toHaveLength(CABECALHO_DE_AVISOS.length);
    expect(linha).toContain("03/11/2026 10:00");
  });
});

describe("leia-me", () => {
  it("diz a data, a versão e descreve cada arquivo e cada coluna", () => {
    const texto = leiaMe({ geradoEm: "2026-12-03T15:05:00Z" });
    expect(texto).toContain("03/12/2026 12:05");
    expect(texto).toMatch(/versão/i);
    expect(ARQUIVOS_DA_EXPORTACAO.map((a) => a.nome)).toEqual([
      "leia-me.txt",
      "clientes.csv",
      "notas.csv",
      "pendencias.csv",
      "avisos.csv",
    ]);
    for (const arquivo of ARQUIVOS_DA_EXPORTACAO) expect(texto).toContain(arquivo.nome);
    for (const coluna of [
      ...CABECALHO_DE_CLIENTES,
      ...CABECALHO_DE_NOTAS,
      ...CABECALHO_DE_PENDENCIAS,
      ...CABECALHO_DE_AVISOS,
    ]) {
      expect(texto).toContain(coluna);
    }
  });

  it("avisa o que fica de fora", () => {
    const texto = leiaMe({ geradoEm: "2026-12-03T15:05:00Z" });
    expect(texto).toMatch(/CPF/);
    expect(texto).toMatch(/XML/);
  });
});
