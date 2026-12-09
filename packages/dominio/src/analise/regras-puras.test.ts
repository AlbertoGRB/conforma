import { describe, expect, it } from "vitest";
import type { NotaLida } from "../nota/index.ts";
import {
  ATIVIDADES_SIMPLES,
  analiseDesatualizada,
  arredondarParaCentavos,
  buracosDeNumeracao,
  chaveDaCausa,
  chaveDaVersaoDoMotor,
  chaveValida,
  comparar,
  dadosLimpos,
  deCentavos,
  descrever,
  diferencaEmCentavos,
  difereDeUmCentavo,
  emCentavos,
  entradaHash,
  formatarPercentual,
  formatarReais,
  iguais,
  normalizar,
  projetar2027,
  somar,
  validarDados,
} from "./index.ts";
import type { AliquotaDeReferencia, PendenciaNova, VersoesDoMotor } from "./index.ts";

describe("decimais em BigInt", () => {
  it("soma sem passar por number", () => {
    expect(somar(["0.10", "0.20", null, "1000000.01"])).toBe("1000000.31");
    expect(somar([])).toBe("0.00");
  });

  it("compara alíquota com zeros à direita", () => {
    expect(iguais("0.90", "0.9000")).toBe(true);
    expect(iguais("0.10", "0.11")).toBe(false);
    expect(iguais(null, null)).toBe(true);
    expect(iguais(null, "0.00")).toBe(false);
    expect(comparar("10.00", "9.99")).toBe(1);
    expect(normalizar("0.9000")).toBe("0.90");
    expect(normalizar("12")).toBe("12.00");
  });

  it("mede a diferença em centavos e reconhece o centavo exato", () => {
    expect(diferencaEmCentavos("10.00", "9.99")).toBe(1n);
    expect(diferencaEmCentavos("9.99", "10.00")).toBe(1n);
    expect(diferencaEmCentavos(null, "1.50")).toBe(150n);
    expect(difereDeUmCentavo("10.00", "10.01")).toBe(true);
    expect(difereDeUmCentavo("10.00", "10.02")).toBe(false);
    expect(difereDeUmCentavo("10.00", "10.00")).toBe(false);
    expect(emCentavos("1234.56")).toBe(123456n);
    expect(deCentavos(5n)).toBe("0.05");
    expect(deCentavos(-123456n)).toBe("-1234.56");
  });

  it("arredonda para o par, como o quantize da prova", () => {
    expect(arredondarParaCentavos("0.125")).toBe("0.12");
    expect(arredondarParaCentavos("0.135")).toBe("0.14");
    expect(arredondarParaCentavos("980")).toBe("980.00");
  });

  it("formata em pt-BR", () => {
    expect(formatarReais("1234.5")).toBe("R$ 1.234,50");
    expect(formatarReais("0.05")).toBe("R$ 0,05");
    expect(formatarReais("1234567.89")).toBe("R$ 1.234.567,89");
    expect(formatarPercentual("0.9")).toBe("0,90%");
    expect(formatarPercentual("0.1250")).toBe("0,125%");
  });

  it("recusa texto que não é decimal", () => {
    expect(() => comparar("abc", "1")).toThrow();
  });
});

describe("chave da causa", () => {
  it("usa só códigos e alíquotas, nos formatos da spec", () => {
    expect(chaveDaCausa("xml_fora_do_leiaute", { modelo: "nfe" })).toBe("nfe");
    expect(chaveDaCausa("grupo_ibscbs_ausente", { modelo: "nfe", ncmOuNbs: "84713012" })).toBe(
      "nfe/84713012",
    );
    expect(
      chaveDaCausa("classificacao_incompativel", {
        modelo: "nfe",
        cst: "200",
        cClassTrib: "200003",
        ncmOuNbs: "84713012",
      }),
    ).toBe("200/200003/84713012");
    expect(
      chaveDaCausa("indicador_incompativel", {
        modelo: "nfse",
        cIndOp: "070101",
        nbs: "115013000",
      }),
    ).toBe("070101/115013000");
    expect(
      chaveDaCausa("local_incidencia_diferente", {
        modelo: "nfse",
        cIndOp: "100301",
        quemDeclarou: "prestador",
      }),
    ).toBe("100301/prestador");
    expect(
      chaveDaCausa("base_diferente", { modelo: "nfe", componentes: ["vFrete", "vDesc", "vFrete"] }),
    ).toBe("nfe/vDesc,vFrete");
    expect(chaveDaCausa("base_diferente", { modelo: "nfe", componentes: [] })).toBe("nfe/-");
    expect(
      chaveDaCausa("ibs_esfera_errada", {
        modelo: "nfe",
        declaradas: { uf: "0.1", mun: "0.0" },
        doMotor: { uf: "0.00", mun: "0.1000" },
      }),
    ).toBe("0.10,0.00>0.00,0.10");
    expect(
      chaveDaCausa("cbs_diferente", {
        modelo: "nfe",
        aliquotaDeclarada: "0.9",
        aliquotaDoMotor: "1.0",
        cClassTrib: "000001",
      }),
    ).toBe("0.90>1.00/000001");
    expect(chaveDaCausa("total_nao_fecha", { modelo: "nfe", campo: "vCBS" })).toBe("vCBS/nfe");
  });

  it("troca caractere fora da lista, corta em 200 e nunca vira vazia", () => {
    const chave = chaveDaCausa("classificacao_incompativel", {
      modelo: "nfe",
      cst: "NOME DA PESSOA",
      cClassTrib: "x".repeat(300),
      ncmOuNbs: null,
    });
    expect(chave.length).toBeLessThanOrEqual(200);
    expect(chaveValida(chave)).toBe(true);
    expect(chave).not.toContain(" ");
    expect(chaveValida("tem espaço")).toBe(false);
    expect(chaveValida("")).toBe(false);
  });
});

describe("dados da pendência", () => {
  it("aceita os campos da lista", () => {
    expect(
      validarDados({
        codigoDoMotor: "REG-011",
        ncm: "84713012",
        admitidas: ["000001"],
        campoDoTotal: "vCBS",
        itensAfetados: [1, 2],
        aliquotaDeclarada: "0.90",
      }),
    ).toEqual({ ok: true });
  });

  it("recusa campo fora da lista, tipo errado e excesso", () => {
    expect(validarDados({ nomeDoCliente: "Fulano" })).toEqual({
      ok: false,
      campo: "nomeDoCliente",
    });
    expect(validarDados({ cpf: "00000000000" })).toEqual({ ok: false, campo: "cpf" });
    expect(validarDados({ aliquotaDeclarada: "abc" })).toEqual({
      ok: false,
      campo: "aliquotaDeclarada",
    });
    expect(validarDados({ campoDoTotal: "vProd" })).toEqual({ ok: false, campo: "campoDoTotal" });
    expect(validarDados({ itensAfetados: Array.from({ length: 51 }, (_, i) => i) })).toEqual({
      ok: false,
      campo: "itensAfetados",
    });
    expect(validarDados({ admitidas: Array.from({ length: 31 }, () => "x") })).toEqual({
      ok: false,
      campo: "admitidas",
    });
    expect(validarDados([])).toEqual({ ok: false, campo: "dados" });
  });

  it("descarta chave sem valor", () => {
    expect(dadosLimpos({ ncm: undefined, cst: "000" } as never)).toEqual({ cst: "000" });
  });
});

describe("descrever", () => {
  it("formata os valores em reais e em percentual", () => {
    const d = descrever({
      codigo: "base_diferente",
      declarado: "1234.56",
      motor: "980.00",
      unidade: "reais",
      dados: {},
    });
    expect(d.oQueEstaErrado).toContain("R$ 1.234,56");
    expect(d.oQueEstaErrado).toContain("R$ 980,00");
    expect(d.titulo).toBe("Base de cálculo diferente");
  });

  it("mostra as alíquotas trocadas", () => {
    const d = descrever({
      codigo: "ibs_esfera_errada",
      declarado: null,
      motor: null,
      unidade: "percentual",
      dados: {
        aliquotaUfDeclarada: "0.10",
        aliquotaMunDeclarada: "0.00",
        aliquotaUfMotor: "0.00",
        aliquotaMunMotor: "0.10",
      },
    });
    expect(d.oQueEstaErrado).toContain("0,10%");
  });

  it("descreve a CBS do total com a frase do motor", () => {
    const d = descrever({
      codigo: "total_nao_fecha",
      declarado: "9.00",
      motor: "10.00",
      unidade: "reais",
      dados: { campoDoTotal: "vCBS" },
    });
    expect(d.oQueEstaErrado).toContain("Total de CBS difere da soma dos itens");
  });

  it("lista as classificações admitidas sem inventar valor", () => {
    const d = descrever({
      codigo: "classificacao_incompativel",
      declarado: null,
      motor: null,
      unidade: null,
      dados: { cst: "200", cClassTrib: "200003", ncm: "84713012", admitidas: ["000001", "200001"] },
    });
    expect(d.oQueEstaErrado).toContain("000001, 200001");
  });
});

describe("buracos de numeração", () => {
  it("acha 18201 entre 18200 e 18202", () => {
    expect(buracosDeNumeracao([18200n, 18202n])).toEqual([{ de: 18201n, ate: 18201n }]);
  });

  it("sequência sem buraco, número repetido e fora de ordem", () => {
    expect(buracosDeNumeracao([1n, 2n, 3n])).toEqual([]);
    expect(buracosDeNumeracao([3n, 1n, 1n, 2n])).toEqual([]);
    expect(buracosDeNumeracao([])).toEqual([]);
    expect(buracosDeNumeracao([5n])).toEqual([]);
  });

  it("nunca extrapola antes do primeiro nem depois do último, e junta intervalo grande", () => {
    expect(buracosDeNumeracao([10n, 20n])).toEqual([{ de: 11n, ate: 19n }]);
    expect(buracosDeNumeracao([1n, 5000n, 5001n, 5004n])).toEqual([
      { de: 2n, ate: 4999n },
      { de: 5002n, ate: 5003n },
    ]);
    expect(buracosDeNumeracao([9007199254740993n, 9007199254740995n])).toEqual([
      { de: 9007199254740994n, ate: 9007199254740994n },
    ]);
  });
});

const versao = (app: string, db = "V0073"): VersoesDoMotor["regimeRegular"] => ({
  motor: "regime-regular",
  versaoApp: app,
  versaoDb: db,
  dataVersaoDb: "2026-11-09",
});

describe("versão do motor", () => {
  const a = {
    versaoRegras: "1.0.0",
    versaoMotor: { regimeRegular: versao("1.7.2"), simplesNacional: null },
  };

  it("análise da mesma versão não está desatualizada", () => {
    expect(analiseDesatualizada(a, a)).toBe(false);
  });

  it("muda a versão do motor, as regras ou a base de dados", () => {
    expect(
      analiseDesatualizada(a, {
        ...a,
        versaoMotor: { regimeRegular: versao("1.7.3"), simplesNacional: null },
      }),
    ).toBe(true);
    expect(
      analiseDesatualizada(a, {
        ...a,
        versaoMotor: { regimeRegular: versao("1.7.2", "V0074"), simplesNacional: null },
      }),
    ).toBe(true);
    expect(analiseDesatualizada(a, { ...a, versaoRegras: "1.1.0" })).toBe(true);
  });

  it("motor que a análise não usou não conta", () => {
    expect(
      analiseDesatualizada(a, {
        ...a,
        versaoMotor: {
          regimeRegular: versao("1.7.2"),
          simplesNacional: {
            motor: "simples-nacional",
            versaoApp: "1.0.2",
            versaoDb: "V0071",
            dataVersaoDb: "2026-10-01",
          },
        },
      }),
    ).toBe(false);
  });

  it("monta a chave de versão", () => {
    expect(chaveDaVersaoDoMotor(a.versaoMotor)).toBe("rr=1.7.2/V0073/2026-11-09;sn=-");
  });
});

const referencia: AliquotaDeReferencia = {
  vigenciaInicio: "2027-01-01",
  vigenciaFim: null,
  uf: null,
  municipioIbge: null,
  cbs: "8.8000",
  ibsEstadual: "0.1000",
  ibsMunicipal: "0.0000",
};
const pendencia = (
  codigo: PendenciaNova["codigo"],
  impactoCentavos: bigint | null,
): PendenciaNova => ({
  codigo,
  severidade: "corrigir",
  item: 1,
  campo: "vBC",
  declarado: "100.00",
  motor: "90.00",
  unidade: "reais",
  impactoCentavos,
  dados: {},
  chaveDaCausa: "nfe",
});

describe("projeção de 2027", () => {
  it("só para base_diferente e desconto_fora_da_base", () => {
    // diferença de R$ 10,00 x (8,80% + 0,10% + 0,00%) = R$ 0,89
    expect(projetar2027(pendencia("base_diferente", 1000n), referencia)).toBe(89n);
    expect(projetar2027(pendencia("desconto_fora_da_base", 1000n), referencia)).toBe(89n);
    expect(projetar2027(pendencia("cbs_diferente", 1000n), referencia)).toBeNull();
    expect(projetar2027(pendencia("total_nao_fecha", 1000n), referencia)).toBeNull();
  });

  it("sem tabela ou sem impacto, nada", () => {
    expect(projetar2027(pendencia("base_diferente", 1000n), null)).toBeNull();
    expect(projetar2027(pendencia("base_diferente", null), referencia)).toBeNull();
  });
});

const nota = {
  versaoLeitor: "2.0.0",
  modelo: "nfe",
  chave: "35260911111111000111550010000000011000000011",
  numero: "1",
  serie: "1",
  emitidaEm: "2026-11-10T10:00:00-03:00",
  competencia: "2026-11",
  ambiente: "producao",
  emitente: {
    cnpj: "11111111000111",
    razaoSocial: "Empresa Ficticia",
    uf: "SP",
    municipioIbge: "3550308",
    simples: false,
    crt: "3",
  },
  municipioFatoGerador: "3550308",
  compraGov: null,
  destinatario: { tipo: "cnpj", cnpj: "22222222000122", uf: "RJ", municipioIbge: "3304557" },
  itens: [],
  totais: { vNF: "10.00", vBC: null, vIBS: null, vCBS: null },
  nfse: null,
} as unknown as NotaLida;

describe("hash da entrada", () => {
  const entrada = {
    notaId: "n1",
    nota,
    simples: { cAtivSN: null, aliquotas: null },
    referencia: null,
    referencia2027: null,
  };

  it("é SHA-256 em hexadecimal e estável", () => {
    expect(entradaHash(entrada)).toMatch(/^[0-9a-f]{64}$/);
    expect(entradaHash(entrada)).toBe(entradaHash({ ...entrada }));
  });

  it("não muda com texto sem efeito no cálculo, muda com a entrada", () => {
    const outraRazao = {
      ...entrada,
      nota: { ...nota, emitente: { ...nota.emitente, razaoSocial: "Outro Nome" } },
    };
    expect(entradaHash(outraRazao)).toBe(entradaHash(entrada));
    const comAliquota = {
      ...entrada,
      simples: { cAtivSN: "01", aliquotas: { pIBS: "0.1", pCBS: "0.9" } },
    };
    expect(entradaHash(comAliquota)).not.toBe(entradaHash(entrada));
    const outroLeitor = { ...entrada, nota: { ...nota, versaoLeitor: "2.1.0" } };
    expect(entradaHash(outroLeitor)).not.toBe(entradaHash(entrada));
  });
});

describe("atividades do Simples", () => {
  it("não está vazia e tem códigos únicos de dois dígitos", () => {
    expect(ATIVIDADES_SIMPLES.length).toBeGreaterThan(0);
    const codigos = ATIVIDADES_SIMPLES.map((a) => a.cAtivSN);
    expect(new Set(codigos).size).toBe(codigos.length);
    for (const a of ATIVIDADES_SIMPLES) {
      expect(a.cAtivSN).toMatch(/^\d{2}$/);
      expect(a.nome.length).toBeGreaterThan(0);
      expect(a.nome).not.toContain("—");
    }
    expect(codigos).toContain("90");
    expect(codigos).toContain("01");
  });
});
