import { describe, expect, it } from "vitest";
import { lerNota } from "../nota/index.ts";
import type { NotaLida } from "../nota/index.ts";
import { lerAmostra } from "../nota/amostras/ler-amostra.ts";
import { analisarNota, validarDados } from "./index.ts";
import type { AnaliseFeita, EntradaDaAnalise } from "./index.ts";
import { motorFalso, VERSAO_RR } from "./testes/motor-falso.ts";
import type { OpcoesDoMotorFalso } from "./testes/motor-falso.ts";

function notaDe(arquivo: string): NotaLida {
  const l = lerNota(lerAmostra("sinteticas", arquivo));
  if (l.tipo !== "nota") throw new Error("amostra ilegível");
  // As amostras da prova são de homologação (tpAmb 2); a regra da decisão 11 não as analisa.
  return { ...l.nota, ambiente: "producao" };
}
const entrada = (nota: NotaLida, extra: Partial<EntradaDaAnalise> = {}): EntradaDaAnalise => ({
  notaId: "11111111-1111-4111-8111-111111111111",
  nota,
  simples: { cAtivSN: null, aliquotas: null },
  referencia: null,
  referencia2027: null,
  ...extra,
});
const portas = (xml: string | null = "<nota/>", opcoes: OpcoesDoMotorFalso = {}) => ({
  motor: motorFalso(opcoes),
  xml: async () => xml,
});
async function analisar(
  nota: NotaLida,
  xml: string | null = "<nota/>",
  extra: Partial<EntradaDaAnalise> = {},
  opcoes: OpcoesDoMotorFalso = {},
) {
  const r = await analisarNota(entrada(nota, extra), portas(xml, opcoes));
  if ("adiada" in r) throw new Error(`adiada: ${r.motivo}`);
  return r;
}
const codigos = (r: AnaliseFeita) => [...new Set(r.pendencias.map((p) => p.codigo))].sort();

const ESPERADO: Record<string, string> = {
  cbs: "cbs_diferente",
  esfera: "ibs_esfera_errada",
  classificacao: "classificacao_incompativel",
  desconto: "desconto_fora_da_base",
  total: "total_nao_fecha",
  grupo: "grupo_ibscbs_ausente",
  centavo: "arredondamento_um_centavo",
  leiaute: "xml_fora_do_leiaute",
  local: "local_incidencia_diferente",
  indicador: "indicador_incompativel",
};

describe("as 21 notas da prova, com o motor simulado", () => {
  const manifesto = JSON.parse(lerAmostra("sinteticas", "manifesto.json")) as Record<
    string,
    string | null
  >;
  expect(Object.keys(manifesto)).toHaveLength(21);

  for (const [arquivo, causa] of Object.entries(manifesto)) {
    it(`${arquivo}: ${causa ?? "sem pendência"}`, async () => {
      const nota = notaDe(arquivo);
      const xml = arquivo.includes("fora-do-leiaute") ? "<invalido/>" : "<nota/>";
      const r = await analisar(nota, xml);
      if (causa === null) {
        expect(r.resultado).toBe("conforme");
        expect(r.pendencias).toEqual([]);
        expect(r.naoApurado).toEqual([]);
        expect(r.simulado).toBe(arquivo.includes("2027"));
        expect(r.conferencias.aliquota).toBe(arquivo.includes("2027") ? "nao_verificada" : "motor");
      } else if (causa === "manual") {
        expect(r.resultado).toBe("nao_apurado");
        expect(r.naoApurado.map((n) => n.motivo)).toEqual(["nfse_prestador_do_simples"]);
        expect(r.pendencias).toEqual([]);
      } else {
        expect(codigos(r)).toEqual([ESPERADO[causa]]);
        expect(r.resultado).toBe("com_pendencia");
      }
      for (const p of r.pendencias) expect(validarDados(p.dados)).toEqual({ ok: true });
    });
  }
});

describe("entrada do motor", () => {
  it("a UF vai do código do município do fato gerador, que é o que o motor confere (REG-018)", async () => {
    // Na amostra a chave começa com 21 (MA), mas o cMunFG é 3550308 (São Paulo).
    const nota = notaDe("nota-18300-correta.xml");
    expect(nota.chave.slice(0, 2)).toBe("21");
    const motor = motorFalso();
    const recebidas: { uf?: string; municipio: number }[] = [];
    const calcular = motor.calcularRegimeGeral.bind(motor);
    motor.calcularRegimeGeral = async (op) => {
      recebidas.push({ ...(op.uf ? { uf: op.uf } : {}), municipio: op.municipio });
      return calcular(op);
    };
    await analisarNota(entrada(nota), { motor, xml: async () => "<nota/>" });
    expect(recebidas).toEqual([{ uf: "SP", municipio: 3550308 }]);
  });
});

describe("detalhes das pendências", () => {
  it("CBS do total, impacto em centavos e chave sem valor em reais", async () => {
    const r = await analisar(notaDe("nota-18305-total-nao-fecha.xml"));
    expect(r.pendencias[0]).toMatchObject({
      codigo: "total_nao_fecha",
      item: 0,
      campo: "vCBS",
      impactoCentavos: 500n,
      chaveDaCausa: "vCBS/nfe",
    });
  });

  it("um centavo é revisar, com impacto de um centavo", async () => {
    const r = await analisar(notaDe("nota-18307-um-centavo.xml"));
    expect(r.pendencias.find((p) => p.codigo === "arredondamento_um_centavo")).toMatchObject({
      severidade: "revisar",
      impactoCentavos: 1n,
      campo: "vCBS",
    });
  });

  it("desconto fora da base guarda a base e o impacto", async () => {
    const r = await analisar(notaDe("nota-18304-desconto-fora-da-base.xml"));
    expect(r.pendencias[0]).toMatchObject({
      codigo: "desconto_fora_da_base",
      declarado: "1000.00",
      motor: "900.00",
      impactoCentavos: 10000n,
    });
  });

  it("grupo ausente é uma pendência por nota, com a lista dos itens", async () => {
    const r = await analisar(notaDe("nota-18306-grupo-ausente.xml"));
    expect(r.pendencias).toHaveLength(1);
    expect(r.pendencias[0]).toMatchObject({ item: 0, dados: { itensAfetados: [2] } });
    expect(r.itens.find((i) => i.n === 2)?.situacao).toBe("sem_grupo");
  });

  it("classificação da NFS-e traz as admitidas e a de indicador, os válidos", async () => {
    const a = await analisar(notaDe("nota-504-nfse-obra-sem-reducao.xml"));
    expect(a.pendencias[0]?.dados.admitidas).toEqual(["000001"]);
    const b = await analisar(notaDe("nota-503-nfse-indicador-de-imovel.xml"));
    expect(b.pendencias[0]?.dados.admitidas).toEqual(["100301"]);
    expect(b.pendencias[0]?.chaveDaCausa).toBe("020201/115013000");
  });

  it("local do prestador: a chave diz quem foi declarado", async () => {
    const r = await analisar(notaDe("nota-502-nfse-local-do-prestador.xml"));
    expect(r.pendencias[0]).toMatchObject({
      chaveDaCausa: "100301/prestador",
      dados: { municipioEsperado: "3550308" },
    });
  });
});

describe("2027 em diante", () => {
  const referencia = {
    vigenciaInicio: "2027-01-01",
    vigenciaFim: null,
    uf: null,
    municipioIbge: null,
    cbs: "8.8000",
    ibsEstadual: "0.0500",
    ibsMunicipal: "0.0500",
  };

  it("com linha vigente e alíquota declarada diferente, a pendência é revisar e simulada", async () => {
    const r = await analisar(notaDe("nota-18309-correta-2027-simulada.xml"), "<nota/>", {
      referencia: { ...referencia, cbs: "9.0000" },
    });
    expect(r.conferencias.aliquota).toBe("referencia");
    expect(r.simulado).toBe(true);
    expect(r.pendencias.length).toBeGreaterThan(0);
    for (const p of r.pendencias) {
      expect(p.codigo).toBe("cbs_diferente");
      expect(p.severidade).toBe("revisar");
    }
  });

  it("com linha vigente igual à declarada, fica conforme e simulada", async () => {
    const r = await analisar(notaDe("nota-18309-correta-2027-simulada.xml"), "<nota/>", {
      referencia,
    });
    expect(r.resultado).toBe("conforme");
    expect(r.simulado).toBe(true);
  });
});

describe("Simples Nacional", () => {
  const comCrt = (crt: "1" | "2" | "4") => {
    const nota = notaDe("nota-18300-correta.xml");
    return {
      ...nota,
      emitente: { ...nota.emitente, crt, simples: true },
      itens: nota.itens.slice(0, 1),
      totais: { ...nota.totais, vBC: "1000.00", vIBS: "1.00", vCBS: "9.00" },
    } as NotaLida;
  };
  const aliquotas = { pIBS: "0.10", pCBS: "0.90" };

  it("com atividade e alíquota, compara IBS e CBS", async () => {
    const r = await analisar(comCrt("1"), "<nota/>", { simples: { cAtivSN: "01", aliquotas } });
    expect(r.versaoMotor.simplesNacional).not.toBeNull();
    expect(r.pendencias).toEqual([]);
    expect(r.resultado).toBe("conforme");
    const errada = comCrt("1");
    const declarado = errada.itens[0]?.declarado;
    if (declarado) declarado.vCBS = "10.00";
    const r2 = await analisar(errada, "<nota/>", { simples: { cAtivSN: "01", aliquotas } });
    expect(codigos(r2)).toContain("cbs_diferente");
  });

  it("sem alíquota confere a atividade e a classificação e sai nao_apurado", async () => {
    const r = await analisar(comCrt("2"), "<nota/>", {
      simples: { cAtivSN: "01", aliquotas: null },
    });
    expect(r.resultado).toBe("nao_apurado");
    expect(r.naoApurado.map((n) => n.motivo)).toEqual(["aliquota_simples_ausente"]);
    expect(r.itens.every((i) => i.situacao === "parcial")).toBe(true);
  });

  it("sem atividade, simples_nao_calculado", async () => {
    const r = await analisar(comCrt("1"), "<nota/>", { simples: { cAtivSN: null, aliquotas } });
    expect(r.naoApurado[0]).toMatchObject({
      motivo: "simples_nao_calculado",
      codigoDoMotor: "CATIVSN_AUSENTE",
    });
    expect(r.resultado).toBe("nao_apurado");
  });

  it("erro de classificação vira pendência mesmo sem alíquota", async () => {
    const nota = comCrt("1");
    const item = nota.itens[0];
    if (item) item.cClassTrib = "999999";
    const r = await analisar(nota, "<nota/>", { simples: { cAtivSN: "01", aliquotas: null } });
    expect(codigos(r)).toEqual(["classificacao_incompativel"]);
  });

  it("CRT 4 é mei_fora_do_escopo sem chamar o motor do Simples", async () => {
    const p = portas();
    const r = (await analisarNota(entrada(comCrt("4")), p)) as AnaliseFeita;
    expect(r.resultado).toBe("nao_apurado");
    expect(r.naoApurado[0]?.motivo).toBe("mei_fora_do_escopo");
    expect(p.motor.chamadas).not.toContain("simples");
  });

  it("sem CRT, regime_ausente", async () => {
    const nota = notaDe("nota-18300-correta.xml");
    const r = await analisar({ ...nota, emitente: { ...nota.emitente, crt: null } });
    expect(r.naoApurado[0]?.motivo).toBe("regime_ausente");
  });
});

describe("bordas", () => {
  it("motor indisponível adia, sem gravar nada", async () => {
    const r = await analisarNota(
      entrada(notaDe("nota-18300-correta.xml")),
      portas("<nota/>", { indisponivel: true }),
    );
    expect(r).toEqual({ adiada: true, motivo: "motor_indisponivel" });
  });

  it("versões diferentes na mesma nota: refaz uma vez e adia se repetir", async () => {
    const outra = { ...VERSAO_RR, versaoApp: "1.7.3" };
    const alternadas = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? VERSAO_RR : outra));
    const r = await analisarNota(
      entrada(notaDe("nota-18300-correta.xml")),
      portas("<nota/>", { versoesRegular: alternadas }),
    );
    expect(r).toEqual({ adiada: true, motivo: "versao_mudou" });
    // uma troca só: a segunda tentativa já vê tudo na versão nova
    const uma = await analisarNota(
      entrada(notaDe("nota-18300-correta.xml")),
      portas("<nota/>", { versoesRegular: [VERSAO_RR, outra] }),
    );
    expect(uma).toMatchObject({ resultado: "conforme", versaoMotor: { regimeRegular: outra } });
  });

  it("REG-028 vira fora_da_reforma, sem pendência", async () => {
    const r = await analisar(
      notaDe("nota-18300-correta.xml"),
      "<nota/>",
      {},
      { recusaDaOperacao: { tipo: "NEGOCIO", codigo: "REG-028" } },
    );
    expect(r.resultado).toBe("fora_da_reforma");
    expect(r.pendencias).toEqual([]);
  });

  it("nota de 2025 é fora_da_reforma sem chamar o motor", async () => {
    const nota = { ...notaDe("nota-18300-correta.xml"), emitidaEm: "2025-09-10T10:00:00-03:00" };
    const p = portas();
    const r = (await analisarNota(entrada(nota), p)) as AnaliseFeita;
    expect(r.resultado).toBe("fora_da_reforma");
    expect(p.motor.chamadas).toEqual([]);
  });

  it("homologação e leitor antigo não vão ao motor", async () => {
    const nota = notaDe("nota-18300-correta.xml");
    const homologacao = await analisar({ ...nota, ambiente: "homologacao" });
    expect(homologacao.naoApurado[0]?.motivo).toBe("nota_de_homologacao");
    const antigo = await analisar({ ...nota, ambiente: "producao", versaoLeitor: "1.0.0" });
    expect(antigo.naoApurado[0]?.motivo).toBe("leitor_desatualizado");
    expect(antigo.resultado).toBe("nao_apurado");
  });

  it("grupos que a análise não cobre viram tributacao_nao_coberta e a nota não sai conforme", async () => {
    const nota = notaDe("nota-18300-correta.xml");
    const item = nota.itens[0];
    if (item) item.gruposNaoConferidos = ["diferimento"];
    const r = await analisar(nota);
    expect(r.naoApurado[0]).toMatchObject({
      item: 1,
      motivo: "tributacao_nao_coberta",
      grupos: ["diferimento"],
    });
    expect(r.resultado).toBe("nao_apurado");
    const gov = await analisar({
      ...notaDe("nota-18300-correta.xml"),
      compraGov: { tpEnteGov: "1", tpOper: null },
    });
    expect(gov.naoApurado[0]?.motivo).toBe("tributacao_nao_coberta");
    expect(gov.resultado).toBe("nao_apurado");
  });

  it("XML apagado não repete o leiaute", async () => {
    const r = await analisar(notaDe("nota-18308-fora-do-leiaute.xml"), null);
    expect(r.conferencias.leiaute).toBe("nao_conferido");
    expect(r.conferidos).not.toContain("xml_fora_do_leiaute");
    expect(r.resultado).toBe("conforme");
  });

  it("teto de 200 pendências: o excesso é contado, não gravado", async () => {
    const base = notaDe("nota-18301-cbs-errada.xml");
    const modelo = base.itens[0];
    if (!modelo?.declarado) throw new Error("amostra sem grupo");
    const itens = Array.from({ length: 250 }, (_, i) => ({
      ...modelo,
      n: i + 1,
      declarado: { ...modelo.declarado, vCBS: "10.00" },
    }));
    const r = await analisar({ ...base, itens: itens as typeof base.itens });
    expect(r.pendencias).toHaveLength(200);
    expect(r.conferencias.pendenciasTruncadas).toBeGreaterThan(0);
  });

  it("falha do motor na operação inteira nunca vira conforme", async () => {
    const nota = notaDe("nota-18300-correta.xml");
    const casos: [NonNullable<OpcoesDoMotorFalso["recusaDaOperacao"]>, string][] = [
      [{ tipo: "NEGOCIO", codigo: "XYZ-001" }, "erro_do_motor"],
      [{ tipo: "CONTRATO", codigo: "CONTRATO" }, "contrato_do_motor"],
      [{ tipo: "ENTRADA_INVALIDA", codigo: "HTTP_400" }, "entrada_recusada_pelo_motor"],
    ];
    for (const [recusaDaOperacao, motivo] of casos) {
      const r = await analisar(nota, "<nota/>", {}, { recusaDaOperacao });
      expect(r.resultado).toBe("nao_apurado");
      expect(r.naoApurado[0]?.motivo).toBe(motivo);
    }
  });
});
