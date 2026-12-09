import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { lerNota, VERSAO_LEITOR } from "./index.ts";
import type { Leitura, NotaLida } from "./index.ts";
import { lerAmostra } from "./amostras/ler-amostra.ts";

function notaDe(xml: string | Uint8Array): NotaLida {
  const leitura = lerNota(xml);
  if (leitura.tipo !== "nota") throw new Error(`esperava nota, veio ${JSON.stringify(leitura)}`);
  return leitura.nota;
}

const nfe = lerAmostra("sinteticas", "nota-18300-correta.xml");
const nfse = lerAmostra("sinteticas", "nota-500-nfse-correta.xml");

describe("NF-e 55", () => {
  it("lê a nota sintética correta com os campos que o harness lia", () => {
    const nota = notaDe(nfe);
    expect(nota).toMatchObject({
      versaoLeitor: VERSAO_LEITOR,
      modelo: "nfe",
      chave: "21250911111111000111558890000000051003360290",
      numero: "18300",
      serie: "889",
      emitidaEm: "2026-11-10T10:00:00-03:00",
      competencia: "2026-11",
      ambiente: "homologacao",
      emitente: {
        cnpj: "11111111000111",
        uf: "MA",
        municipioIbge: "2111300",
        simples: false,
        crt: "3",
      },
      municipioFatoGerador: "3550308",
      compraGov: null,
      destinatario: { tipo: "cnpj", cnpj: "22222222000122", uf: "RJ", municipioIbge: "3304557" },
      totais: { vNF: "1250.00", vBC: "1250.00", vIBS: "1.00", vCBS: "9.00" },
      nfse: null,
    });
    expect(nota.itens).toHaveLength(2);
    expect(nota.itens[0]).toEqual({
      n: 1,
      ncm: "84713012",
      nbs: null,
      cfop: "6101",
      descricao: "PRODUTO SINTETICO 1",
      quantidade: "2.0000",
      unidade: "UN",
      componentes: {
        vProd: "1000.00",
        vFrete: "0.00",
        vSeg: "0.00",
        vOutro: "0.00",
        vDesc: "0.00",
        vICMS: "0.00",
        vFCP: "0.00",
        vPIS: "0.00",
        vCOFINS: "0.00",
      },
      cst: "000",
      cClassTrib: "000001",
      gruposNaoConferidos: [],
      declarado: {
        vBC: "1000.00",
        pIBSUF: "0.10",
        vIBSUF: "1.00",
        pIBSMun: "0.00",
        vIBSMun: "0.00",
        vIBS: "1.00",
        pCBS: "0.90",
        vCBS: "9.00",
      },
    });
    expect(nota.itens[1]).toMatchObject({
      n: 2,
      ncm: "10063011",
      unidade: "KG",
      cst: "200",
      cClassTrib: "200003",
    });
  });

  it("lê a amostra oficial da Receita, emitida em 2025", () => {
    const nota = notaDe(lerAmostra("oficiais", "receita-nfe_valido.xml"));
    expect(nota).toMatchObject({ modelo: "nfe", numero: "5", competencia: "2025-09" });
    expect(nota.emitente.cnpj).toBe("11111111000111");
  });

  it("lê item sem o grupo IBSCBS como declarado nulo", () => {
    const nota = notaDe(lerAmostra("sinteticas", "nota-18306-grupo-ausente.xml"));
    expect(nota.itens.some((item) => item.declarado === null)).toBe(true);
  });

  it("lê a NFC-e 65 sem destinatário", () => {
    const nfce = nfe
      .replace("<mod>55</mod>", "<mod>65</mod>")
      .replace(/<dest>[\s\S]*?<\/dest>/, "");
    expect(notaDe(nfce)).toMatchObject({
      modelo: "nfce",
      destinatario: { tipo: "ausente", cnpj: null, uf: null, municipioIbge: null },
    });
  });

  it("guarda do destinatário pessoa física só o tipo: o CPF nunca sai do leitor", () => {
    const cpf = nfe.replace(
      /<dest>\s*<CNPJ>22222222000122<\/CNPJ>/,
      "<dest><CPF>12345678909</CPF>",
    );
    const nota = notaDe(cpf);
    expect(nota.destinatario).toMatchObject({ tipo: "cpf", cnpj: null });
    expect(JSON.stringify(nota)).not.toContain("12345678909");
  });

  it("marca destinatário do exterior", () => {
    const exterior = nfe
      .replace(
        /<dest>\s*<CNPJ>22222222000122<\/CNPJ>/,
        "<dest><idEstrangeiro>ABC123</idEstrangeiro>",
      )
      .replace("<UF>RJ</UF>", "<UF>EX</UF>");
    expect(notaDe(exterior).destinatario.tipo).toBe("exterior");
  });

  it("acha a nota dentro de nfeProc com protocolo", () => {
    const soNota = /<NFe>[\s\S]*<\/NFe>/.exec(nfe)![0];
    const procNFe = `<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" versao="4.00">${soNota}<protNFe versao="4.00"><infProt><tpAmb>2</tpAmb><cStat>100</cStat></infProt></protNFe></nfeProc>`;
    expect(notaDe(procNFe).numero).toBe("18300");
    expect(
      notaDe(
        soNota.replace(
          "<NFe>",
          `<NFe xmlns="http://www.portalfiscal.inf.br/nfe" xmlns:ds="http://www.w3.org/2000/09/xmldsig#">`,
        ),
      ).numero,
    ).toBe("18300");
  });

  it("marca o emitente do Simples pelo CRT", () => {
    expect(notaDe(nfe.replace("<CRT>3</CRT>", "<CRT>1</CRT>")).emitente.simples).toBe(true);
    expect(notaDe(nfe.replace("<CRT>3</CRT>", "")).emitente.simples).toBeNull();
  });

  it("lê os bytes em UTF-8 com BOM e em ISO-8859-1", () => {
    const comBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(nfe)]);
    expect(notaDe(comBom).numero).toBe("18300");
    const latim1 = Buffer.from(
      nfe.replace("encoding='UTF-8'", "encoding='ISO-8859-1'").replace("SAO LUIS", "SÃO LUÍS"),
      "latin1",
    );
    expect(notaDe(latim1).numero).toBe("18300");
  });

  it("recusa com motivo fixo o que o leiaute não permite", () => {
    const casos: [string, string][] = [
      [nfe.replace("<mod>55</mod>", "<mod>57</mod>"), "modelo_nao_suportado"],
      [nfe.replace(/<dhEmi>[^<]*<\/dhEmi>/, "<dhEmi>2026-11-10</dhEmi>"), "data_invalida"],
      [nfe.replace(/Id="NFe\d{44}"/, 'Id="NFe123"'), "chave_invalida"],
      [nfe.replace("<tpAmb>2</tpAmb>", "<tpAmb>7</tpAmb>"), "ambiente_invalido"],
      [nfe.replace(/<det nItem[\s\S]*<\/det>/, ""), "sem_itens"],
      [nfe.replace("<vNF>1250.00</vNF>", ""), "total_ausente"],
      [nfe.replace("</enviNFe>", "<NFe/></enviNFe>"), "varias_notas"],
    ];
    for (const [xml, motivo] of casos) {
      expect(lerNota(xml)).toEqual({ tipo: "fora_do_leiaute", motivo });
    }
  });
});

describe("NFS-e nacional", () => {
  it("lê a nota sintética com os dados próprios", () => {
    const nota = notaDe(nfse);
    expect(nota).toMatchObject({
      modelo: "nfse",
      chave: "41137002211111111000111000000000022826054848833960",
      numero: "500",
      serie: "900",
      emitidaEm: "2026-11-10T09:59:00-03:00",
      competencia: "2026-11",
      ambiente: "homologacao",
      emitente: {
        cnpj: "11111111000111",
        uf: "PR",
        municipioIbge: "4113700",
        simples: false,
        crt: null,
      },
      municipioFatoGerador: null,
      compraGov: null,
      destinatario: { tipo: "cnpj", cnpj: "22222222000122", uf: "SP", municipioIbge: "3550308" },
      totais: { vNF: "1000.00", vBC: "980.00", vIBS: "0.98", vCBS: "8.82" },
    });
    expect(nota.nfse).toEqual({
      cIndOp: "100301",
      cLocalidadeIncid: "3550308",
      cTribNac: "010101",
      opSimpNac: "1",
      vServ: "1000.00",
      vDescIncond: "0.00",
      vISSQN: "20.00",
      vPIS: "0.00",
      vCOFINS: "0.00",
      vIBSTot: "0.98",
      municipioPrestador: "4113700",
      municipioTomador: "3550308",
      municipioPrestacao: "4113700",
      dataCompetencia: "2026-11-10",
      cLocIncid: "4113700",
      municipioDestinatarioIbscbs: null,
      situacao: "comum",
    });
    expect(nota.itens).toHaveLength(1);
    expect(nota.itens[0]).toMatchObject({
      n: 1,
      nbs: "115013000",
      ncm: null,
      descricao: null,
      cst: "000",
      cClassTrib: "000001",
      declarado: {
        vBC: "980.00",
        pIBSUF: "0.10",
        vIBSUF: "0.98",
        pIBSMun: "0.00",
        vIBSMun: "0.00",
        vIBS: "0.98",
        pCBS: "0.90",
        vCBS: "8.82",
      },
    });
  });

  it("nunca leva texto livre da NFS-e: nem o serviço, nem o tomador", () => {
    const comTexto = nfse.replace(
      "<xDescServ>dfssdhsd</xDescServ>",
      "<xDescServ>Consulta da paciente Maria Souza</xDescServ>",
    );
    const json = JSON.stringify(lerNota(comTexto));
    expect(json).not.toMatch(/Maria|Souza|paciente|TOMADOR EXEMPLO/);
  });

  it("lê a amostra oficial sem o grupo IBSCBS: declarado e dados do IBS ficam nulos", () => {
    const nota = notaDe(lerAmostra("oficiais", "receita-nfse_valido_sem_IBSCBS.xml"));
    expect(nota.modelo).toBe("nfse");
    expect(nota.itens[0]!.declarado).toBeNull();
    expect(nota.nfse).toMatchObject({ cIndOp: null, vIBSTot: null, vServ: "1000.00" });
    expect(nota.totais).toMatchObject({ vBC: null, vIBS: null, vCBS: null });
  });

  it("lê a amostra oficial com IBSCBS", () => {
    const nota = notaDe(lerAmostra("oficiais", "receita-nfse_valido_com_IBSCBS.xml"));
    expect(nota.nfse?.cIndOp).not.toBeNull();
    expect(nota.itens[0]!.declarado?.vBC).toBe("950.00");
  });

  it("marca o prestador optante do Simples", () => {
    expect(
      notaDe(nfse.replace("<opSimpNac>1</opSimpNac>", "<opSimpNac>3</opSimpNac>")).emitente.simples,
    ).toBe(true);
  });

  it("soma estado e município no IBS do item sem ponto flutuante", () => {
    const soma = nfse
      .replace("<vIBSUF>0.98</vIBSUF>", "<vIBSUF>0.10</vIBSUF>")
      .replace("<vIBSMun>0.00</vIBSMun>", "<vIBSMun>0.2</vIBSMun>");
    expect(notaDe(soma).itens[0]!.declarado?.vIBS).toBe("0.30");
  });
});

describe("cancelamento", () => {
  const evento = (tipo: string) =>
    `<?xml version="1.0"?><procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><evento versao="1.00"><infEvento Id="ID1101112125091111111100011155889000000005100336029001"><cOrgao>35</cOrgao><tpAmb>2</tpAmb><CNPJ>11111111000111</CNPJ><chNFe>21250911111111000111558890000000051003360290</chNFe><tpEvento>${tipo}</tpEvento><nSeqEvento>1</nSeqEvento></infEvento></evento></procEventoNFe>`;

  it("devolve a chave da nota cancelada", () => {
    expect(lerNota(evento("110111"))).toEqual({
      tipo: "cancelamento",
      chave: "21250911111111000111558890000000051003360290",
    });
  });

  it("recusa outro tipo de evento", () => {
    expect(lerNota(evento("110110"))).toEqual({
      tipo: "fora_do_leiaute",
      motivo: "evento_nao_tratado",
    });
  });
});

describe("o que não é nota", () => {
  it("separa PDF renomeado, texto, vazio e XML de outro assunto", () => {
    const pdf = Buffer.from(
      "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n\u0000\u0001",
      "latin1",
    );
    for (const entrada of [
      pdf,
      "",
      "   ",
      "olá, mundo",
      '{"a":1}',
      "<html><body>oi</body></html>",
      "<pedido><item/></pedido>",
    ]) {
      expect(lerNota(entrada)).toEqual({ tipo: "nao_e_nota" });
    }
  });

  it("trata XML truncado como fora do leiaute", () => {
    const truncado = nfe.slice(0, nfe.length / 2);
    expect(lerNota(truncado)).toEqual({ tipo: "fora_do_leiaute", motivo: "xml_malformado" });
    expect(lerNota(`${nfe}<lixo`)).toEqual({ tipo: "fora_do_leiaute", motivo: "xml_malformado" });
  });
});

describe("amostras da prova", () => {
  const pasta = fileURLToPath(
    new URL("../../../../prova-motor/amostras/sinteticas/", import.meta.url),
  );
  const arquivos = readdirSync(pasta).filter((nome) => nome.endsWith(".xml"));

  it("lê as 21 notas sintéticas, inclusive as que a prova marca como fora do leiaute", () => {
    expect(arquivos).toHaveLength(21);
    for (const arquivo of arquivos) {
      const leitura: Leitura = lerNota(lerAmostra("sinteticas", arquivo));
      expect(leitura.tipo, arquivo).toBe("nota");
    }
  });

  it("mantém o número de cada nota", () => {
    for (const arquivo of arquivos) {
      const numero = /nota-(\d+)-/.exec(arquivo)![1];
      expect(notaDe(lerAmostra("sinteticas", arquivo)).numero, arquivo).toBe(numero);
    }
  });
});

describe("leitor 2.0.0", () => {
  it("avisa a versão nova", () => {
    expect(VERSAO_LEITOR).toBe("2.0.0");
  });

  it("lê CRT, cMunFG e deixa o município do endereço à parte", () => {
    const xml = nfe
      .replace("<CRT>3</CRT>", "<CRT>1</CRT>")
      .replace("<cMunFG>3550308</cMunFG>", "<cMunFG>3304557</cMunFG>");
    const nota = notaDe(xml);
    expect(nota.emitente.crt).toBe("1");
    expect(nota.emitente.simples).toBe(true);
    expect(nota.municipioFatoGerador).toBe("3304557");
    expect(nota.emitente.municipioIbge).toBe("2111300");
  });

  it("CRT fora da lista vira nulo", () => {
    expect(notaDe(nfe.replace("<CRT>3</CRT>", "<CRT>9</CRT>")).emitente.crt).toBeNull();
  });

  it("lê a compra governamental da NF-e e da NFS-e", () => {
    const comGov = nfe.replace(
      "<cMunFG>3550308</cMunFG>",
      "<cMunFG>3550308</cMunFG><gCompraGov><tpEnteGov>1</tpEnteGov><tpOperGov>2</tpOperGov></gCompraGov>",
    );
    expect(notaDe(comGov).compraGov).toEqual({ tpEnteGov: "1", tpOper: "2" });
    const oficial = notaDe(lerAmostra("oficiais", "receita-nfse_valido_com_IBSCBS.xml"));
    expect(oficial.compraGov).toEqual({ tpEnteGov: "1", tpOper: "2" });
    expect(oficial.nfse).toMatchObject({
      dataCompetencia: "2026-04-29",
      cLocIncid: "4113700",
      situacao: "comum",
    });
  });

  it("marca os grupos que a análise ainda não confere", () => {
    const xml = nfe.replace(
      "</gIBSCBS>",
      "<gTribRegular><CSTReg>000</CSTReg></gTribRegular></gIBSCBS>",
    );
    const nota = notaDe(xml);
    expect(nota.itens[0]?.gruposNaoConferidos).toContain("tributacao_regular");
    expect(nota.itens[1]?.gruposNaoConferidos).toEqual([]);
    const comImportacao = notaDe(nfe.replace("<vII>0.00</vII>", "<vII>1.00</vII>"));
    expect(comImportacao.itens[0]?.gruposNaoConferidos).toEqual(["componente_de_base_extra"]);
  });

  it("a NFS-e de locação 9903 e a de salão parceiro saem marcadas", () => {
    const locacao = notaDe(
      nfse.replace("<cTribNac>010101</cTribNac>", "<cTribNac>990301</cTribNac>"),
    );
    expect(locacao.nfse?.situacao).toBe("locacao_9903");
    const salao = notaDe(nfse.replace("<serv>", "<serv><gSalaoParceiro/>"));
    expect(salao.nfse?.situacao).toBe("salao_parceiro");
  });

  it("lê o município do destinatário do grupo IBSCBS", () => {
    const xml = nfse.replace(
      "<cIndOp>",
      "<dest><end><endNac><cMun>3304557</cMun></endNac></end></dest><cIndOp>",
    );
    expect(notaDe(xml).nfse?.municipioDestinatarioIbscbs).toBe("3304557");
  });
});
