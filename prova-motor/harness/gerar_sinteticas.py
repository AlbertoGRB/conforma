"""Gera NF-e e NFS-e sintéticas para a prova do motor (spike, não é código de produto).

Parte dos modelos oficiais do repositório da Receita e deixa o próprio motor calcular
o grupo IBS/CBS (na NF-e ele também escreve o XML; na NFS-e o script preenche o grupo
com os valores que o motor devolveu). Só então injeta um erro conhecido por nota.
O gabarito vai para manifesto.json, que o conferir.py usa para medir o acerto.

Uso: python -I gerar_sinteticas.py [--carga 1000]
"""
import argparse
import copy
import json
import sys
import xml.etree.ElementTree as ET
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from conferir import CENTAVO, NFE, NFSE, NS, TPDOC_NFSE, chamar  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
MODELO = RAIZ / "fontes/regime-regular/src/test/resources/xml/nfe/valido/nota/nfe_valido.xml"
MODELO_NFSE = RAIZ / "fontes/regime-regular/src/test/resources/xml/nfse/valido/nota/nfse_valido_com_IBSCBS.xml"
SAIDA = RAIZ / "amostras/sinteticas"
CARGA = RAIZ / "amostras/carga"
CARGA_NFSE = RAIZ / "amostras/carga-nfse"
ET.register_namespace("ds", "http://www.w3.org/2000/09/xmldsig#")


def gravar(arvore, caminho, padrao):
    """O ElementTree só guarda um namespace padrão por vez; troca antes de cada gravação."""
    ET.register_namespace("", padrao)
    arvore.write(caminho, encoding="UTF-8", xml_declaration=True)

NOTEBOOK = {"ncm": "84713012", "cst": "000", "cClassTrib": "000001", "q": "2", "u": "UN", "vProd": "1000.00"}
ARROZ = {"ncm": "10063011", "cst": "200", "cClassTrib": "200003", "q": "50", "u": "KG", "vProd": "250.00"}
EM_2026 = "2026-11-10T10:00:00-03:00"
EM_2027 = "2027-03-10T10:00:00-03:00"


def tag(nome):
    return f"{{{NFE}}}{nome}"


def grupos_do_motor(itens, emissao):
    entrada = {"id": "sintetica", "versao": "1.0.0", "dhFatoGerador": emissao,
               "municipio": 3550308, "uf": "SP", "itens": []}
    for numero, item in enumerate(itens, 1):
        status, base, _ = chamar("/base-calculo/base-calculo-unificada", {
            "anoFatoGerador": int(emissao[:4]), "tipoDocumento": 55, "natureza": "bem",
            "vProd": float(item["vProd"]), "vDesc": 0 if item.get("base_sem_desconto") else float(item.get("vDesc", 0)),
            "vFrete": 0, "vSeg": 0, "vOutro": 0, "vIS": 0, "vPIS": 0, "vCOFINS": 0, "vICMS": 0, "vFCP": 0,
        })
        assert status == 200, base
        linha = {"numero": numero, "ncm": item["ncm"], "cst": item["cst"], "cClassTrib": item["cClassTrib"],
                 "baseCalculo": float(base["baseRG"]), "quantidade": float(item["q"]), "unidade": item["u"]}
        if emissao >= "2027":
            linha["aliquotasNominais"] = {"cbs": 8.8, "ibsEstadual": 0.05, "ibsMunicipal": 0.05}
        entrada["itens"].append(linha)
    status, roc, _ = chamar("/regime-geral", entrada, cru=True)
    assert status == 200, roc
    status, xml, _ = chamar("/xml/generate?tipo=nfe", roc, cru=True)
    assert status == 200, xml
    return ET.fromstring(xml)


def trocar(pai, velho, novo):
    pai.insert(list(pai).index(velho), novo)
    pai.remove(velho)


def montar(numero, itens, emissao=EM_2026):
    arvore = ET.parse(MODELO)
    inf = arvore.getroot().find(".//n:infNFe", NS)
    ide = inf.find("n:ide", NS)
    for campo, valor in (("cUF", "35"), ("nNF", str(numero)), ("dhEmi", emissao), ("cMunFG", "3550308")):
        ide.find(f"n:{campo}", NS).text = valor
    if ide.find("n:dhSaiEnt", NS) is not None:
        ide.find("n:dhSaiEnt", NS).text = emissao

    modelo_det = inf.find("n:det", NS)
    posicao = list(inf).index(modelo_det)
    for det in inf.findall("n:det", NS):
        inf.remove(det)
    for i, item in enumerate(itens, 1):
        det = copy.deepcopy(modelo_det)
        det.set("nItem", str(i))
        prod = det.find("n:prod", NS)
        quantidade, valor = Decimal(item["q"]), Decimal(item["vProd"])
        for campo, texto in (("cProd", f"SINT{i:03d}"), ("xProd", f"PRODUTO SINTETICO {i}"), ("NCM", item["ncm"]),
                             ("uCom", item["u"]), ("qCom", f"{quantidade:.4f}"), ("vUnCom", f"{valor / quantidade:.2f}"),
                             ("vProd", item["vProd"]), ("uTrib", item["u"]), ("qTrib", f"{quantidade:.4f}"),
                             ("vUnTrib", f"{valor / quantidade:.2f}")):
            prod.find(f"n:{campo}", NS).text = texto
        if Decimal(item.get("vDesc", "0")) > 0:
            desconto = ET.Element(tag("vDesc"))
            desconto.text = item["vDesc"]
            prod.insert(list(prod).index(prod.find("n:indTot", NS)), desconto)
        inf.insert(posicao + i - 1, det)

    grupos = grupos_do_motor(itens, emissao)
    for gdet in grupos.findall("n:det", NS):
        imposto = inf.find(f"n:det[@nItem='{gdet.get('nItem')}']/n:imposto", NS)
        trocar(imposto, imposto.find("n:IBSCBS", NS), gdet.find("n:imposto/n:IBSCBS", NS))
    total = inf.find("n:total", NS)
    trocar(total, total.find("n:IBSCBSTot", NS), grupos.find("n:total/n:IBSCBSTot", NS))

    icms = total.find("n:ICMSTot", NS)
    soma_prod = sum(Decimal(i["vProd"]) for i in itens)
    soma_desc = sum(Decimal(i.get("vDesc", "0")) for i in itens)
    icms.find("n:vProd", NS).text = f"{soma_prod:.2f}"
    icms.find("n:vDesc", NS).text = f"{soma_desc:.2f}"
    icms.find("n:vNF", NS).text = f"{soma_prod - soma_desc:.2f}"
    return arvore, inf


def grupo(inf, n):
    return inf.find(f"n:det[@nItem='{n}']/n:imposto/n:IBSCBS/n:gIBSCBS", NS)


def setar(no, caminho, valor):
    no.find(caminho, NS).text = valor


def fechar_total(inf):
    tot = inf.find("n:total/n:IBSCBSTot", NS)
    grupos = inf.findall("n:det/n:imposto/n:IBSCBS/n:gIBSCBS", NS)
    for caminho_total, caminho_item in (("n:vBCIBSCBS", "n:vBC"), ("n:gIBS/n:gIBSUF/n:vIBSUF", "n:gIBSUF/n:vIBSUF"),
                                        ("n:gIBS/n:gIBSMun/n:vIBSMun", "n:gIBSMun/n:vIBSMun"),
                                        ("n:gIBS/n:vIBS", "n:vIBS"), ("n:gCBS/n:vCBS", "n:gCBS/n:vCBS")):
        soma = sum(Decimal(g.find(caminho_item, NS).text) for g in grupos)
        setar(tot, caminho_total, f"{soma:.2f}")


def cbs_errada(inf):
    setar(grupo(inf, 1), "n:gCBS/n:pCBS", "1.00")
    setar(grupo(inf, 1), "n:gCBS/n:vCBS", "10.00")
    fechar_total(inf)


def esfera_trocada(inf):
    g = grupo(inf, 1)
    setar(g, "n:gIBSUF/n:pIBSUF", "0.00")
    setar(g, "n:gIBSUF/n:vIBSUF", "0.00")
    setar(g, "n:gIBSMun/n:pIBSMun", "0.10")
    setar(g, "n:gIBSMun/n:vIBSMun", "1.00")
    fechar_total(inf)


def ncm_de_notebook_como_cesta_basica(inf):
    setar(inf, "n:det[@nItem='1']/n:prod/n:NCM", NOTEBOOK["ncm"])


def total_nao_fecha(inf):
    tot = inf.find("n:total/n:IBSCBSTot", NS)
    setar(tot, "n:gCBS/n:vCBS", f"{Decimal(tot.find('n:gCBS/n:vCBS', NS).text) + 5:.2f}")


def sem_grupo_no_item_2(inf):
    imposto = inf.find("n:det[@nItem='2']/n:imposto", NS)
    imposto.remove(imposto.find("n:IBSCBS", NS))
    fechar_total(inf)


def um_centavo(inf):
    setar(grupo(inf, 1), "n:gCBS/n:vCBS", "9.01")
    fechar_total(inf)


def fora_de_ordem(inf):
    ibscbs = inf.find("n:det[@nItem='1']/n:imposto/n:IBSCBS", NS)
    classificacao = ibscbs.find("n:cClassTrib", NS)
    ibscbs.remove(classificacao)
    ibscbs.insert(0, classificacao)


NOTAS = [
    (18300, "correta", [NOTEBOOK, ARROZ], EM_2026, None, None),
    (18301, "cbs-errada", [NOTEBOOK, ARROZ], EM_2026, cbs_errada, "cbs"),
    (18302, "esfera-trocada", [NOTEBOOK, ARROZ], EM_2026, esfera_trocada, "esfera"),
    (18303, "classificacao-incompativel", [dict(ARROZ, q="1", u="UN", vProd="1000.00")], EM_2026,
     ncm_de_notebook_como_cesta_basica, "classificacao"),
    (18304, "desconto-fora-da-base", [dict(NOTEBOOK, vDesc="100.00", base_sem_desconto=True)], EM_2026, None, "desconto"),
    (18305, "total-nao-fecha", [NOTEBOOK, ARROZ], EM_2026, total_nao_fecha, "total"),
    (18306, "grupo-ausente", [NOTEBOOK, ARROZ], EM_2026, sem_grupo_no_item_2, "grupo"),
    (18307, "um-centavo", [NOTEBOOK, ARROZ], EM_2026, um_centavo, "centavo"),
    (18308, "fora-do-leiaute", [NOTEBOOK, ARROZ], EM_2026, fora_de_ordem, "leiaute"),
    (18309, "correta-2027-simulada", [NOTEBOOK, ARROZ], EM_2027, None, None),
]


# NFS-e: prestador em Londrina (PR), tomador em São Paulo (SP). No cIndOp 100301 o IBS
# vai para o endereço do tomador, então o município certo de incidência é São Paulo.
SUPORTE_TI = {"nbs": "115013000", "cIndOp": "100301", "cst": "000", "cClassTrib": "000001",
              "vServ": "1000.00", "pISS": "2.00"}
OBRA_SEM_REDUCAO = {"nbs": "101011100", "cIndOp": "020201", "cst": "000", "cClassTrib": "000001",
                    "vServ": "1000.00", "pISS": "2.00"}
TOMADOR = ("3550308", "São Paulo")
PRESTADOR = ("4113700", "Londrina")


def efetiva(grupo, nominal):
    return (grupo.get("gRed") or {}).get("pAliqEfet", grupo[nominal])


def montar_nfse(numero, servico, competencia="2026-11-10"):
    arvore = ET.parse(MODELO_NFSE)
    inf = arvore.getroot().find("s:infNFSe", NS)
    dps = inf.find("s:DPS/s:infDPS", NS)
    for no, campo, valor in ((inf, "s:nNFSe", str(numero)), (inf, "s:dhProc", f"{competencia}T10:00:00-03:00"),
                             (dps, "s:dhEmi", f"{competencia}T09:59:00-03:00"), (dps, "s:dCompet", competencia),
                             (dps, "s:nDPS", str(numero)), (dps, "s:toma/s:end/s:endNac/s:cMun", TOMADOR[0]),
                             (dps, "s:serv/s:cServ/s:cNBS", servico["nbs"])):
        setar(no, campo, valor)

    valor, desconto = Decimal(servico["vServ"]), Decimal(servico.get("vDesc", "0"))
    setar(dps, "s:valores/s:vServPrest/s:vServ", f"{valor:.2f}")
    if desconto:
        grupo_desconto = ET.Element(f"{{{NFSE}}}vDescCondIncond")
        ET.SubElement(grupo_desconto, f"{{{NFSE}}}vDescIncond").text = f"{desconto:.2f}"
        dps.find("s:valores", NS).insert(1, grupo_desconto)
    base_iss = valor - desconto
    aliquota_iss = Decimal(servico["pISS"])
    iss = (base_iss * aliquota_iss / 100).quantize(CENTAVO)
    for campo, texto in (("vBC", base_iss), ("pAliqAplic", aliquota_iss), ("vISSQN", iss), ("vLiq", base_iss)):
        setar(inf, f"s:valores/s:{campo}", f"{texto:.2f}")

    ib_dps = dps.find("s:IBSCBS", NS)
    for compra_governamental in ("s:tpOper", "s:gRefNFSe", "s:tpEnteGov"):
        el = ib_dps.find(compra_governamental, NS)
        if el is not None:
            ib_dps.remove(el)
    setar(ib_dps, "s:cIndOp", servico["cIndOp"])
    setar(ib_dps, "s:valores/s:trib/s:gIBSCBS/s:CST", servico["cst"])
    setar(ib_dps, "s:valores/s:trib/s:gIBSCBS/s:cClassTrib", servico["cClassTrib"])

    ano = int(competencia[:4])
    status, base, _ = chamar("/base-calculo/base-calculo-unificada-nfse", {
        "anoFatoGerador": ano, "opSimpNac": 1, "situacao": "comum", "vServ": float(valor),
        "vDescIncond": 0 if servico.get("base_sem_desconto") else float(desconto), "vISSQN": float(iss),
    })
    assert status == 200 and base.get("baseRG") is not None, base
    item = {"numero": 1, "nbs": servico["nbs"], "cst": servico["cst"], "cClassTrib": servico["cClassTrib"],
            "baseCalculo": float(base["baseRG"]), "quantidade": 1, "unidade": "UN"}
    if ano >= 2027:
        item["aliquotasNominais"] = {"cbs": 8.8, "ibsEstadual": 0.05, "ibsMunicipal": 0.05}
    status, resposta, _ = chamar("/observabilidade/regime-geral", {
        "id": "sintetica-nfse", "versao": "1.0.0", "dhFatoGerador": f"{competencia}T00:00:00-03:00",
        "municipio": int(TOMADOR[0]), "uf": "SP", "tpDoc": TPDOC_NFSE, "itens": [item],
    })
    objeto = resposta["objetos"][0] if status == 200 else {}
    assert objeto.get("estadoItem") in ("CALCULADO", "CALCULO_SIMULADO"), resposta
    g = objeto["tribCalc"]["IBSCBS"]["gIBSCBS"]

    ib = inf.find("s:IBSCBS", NS)
    for campo, texto in (
        ("s:cLocalidadeIncid", TOMADOR[0]), ("s:xLocalidadeIncid", TOMADOR[1]), ("s:valores/s:vBC", g["vBC"]),
        ("s:valores/s:uf/s:pIBSUF", g["gIBSUF"]["pIBSUF"]), ("s:valores/s:uf/s:pAliqEfetUF", efetiva(g["gIBSUF"], "pIBSUF")),
        ("s:valores/s:mun/s:pIBSMun", g["gIBSMun"]["pIBSMun"]), ("s:valores/s:mun/s:pAliqEfetMun", efetiva(g["gIBSMun"], "pIBSMun")),
        ("s:valores/s:fed/s:pCBS", g["gCBS"]["pCBS"]), ("s:valores/s:fed/s:pAliqEfetCBS", efetiva(g["gCBS"], "pCBS")),
        ("s:totCIBS/s:vTotNF", f"{base_iss:.2f}"), ("s:totCIBS/s:gIBS/s:vIBSTot", g["vIBS"]),
        ("s:totCIBS/s:gIBS/s:gIBSUFTot/s:vIBSUF", g["gIBSUF"]["vIBSUF"]),
        ("s:totCIBS/s:gIBS/s:gIBSMunTot/s:vIBSMun", g["gIBSMun"]["vIBSMun"]),
        ("s:totCIBS/s:gCBS/s:vCBS", g["gCBS"]["vCBS"]),
    ):
        setar(ib, campo, str(texto))
    return arvore, inf, dps


def somar(no, caminho, parcela):
    setar(no, caminho, f"{Decimal(no.find(caminho, NS).text) + parcela:.2f}")


def nfse_cbs_errada(inf, dps):
    ib = inf.find("s:IBSCBS", NS)
    setar(ib, "s:valores/s:fed/s:pCBS", "1.00")
    setar(ib, "s:valores/s:fed/s:pAliqEfetCBS", "1.00")
    base = Decimal(ib.find("s:valores/s:vBC", NS).text)
    setar(ib, "s:totCIBS/s:gCBS/s:vCBS", f"{(base / 100).quantize(CENTAVO):.2f}")


def nfse_local_do_prestador(inf, dps):
    setar(inf, "s:IBSCBS/s:cLocalidadeIncid", PRESTADOR[0])
    setar(inf, "s:IBSCBS/s:xLocalidadeIncid", PRESTADOR[1])


def nfse_indicador_de_imovel(inf, dps):
    setar(dps, "s:IBSCBS/s:cIndOp", "020201")


def nfse_um_centavo(inf, dps):
    somar(inf, "s:IBSCBS/s:totCIBS/s:gCBS/s:vCBS", CENTAVO)


def nfse_total_nao_fecha(inf, dps):
    somar(inf, "s:IBSCBS/s:totCIBS/s:gIBS/s:vIBSTot", Decimal("1.00"))


def nfse_fora_de_ordem(inf, dps):
    grupo_trib = dps.find("s:IBSCBS/s:valores/s:trib/s:gIBSCBS", NS)
    classificacao = grupo_trib.find("s:cClassTrib", NS)
    grupo_trib.remove(classificacao)
    grupo_trib.insert(0, classificacao)


def nfse_prestador_do_simples(inf, dps):
    setar(dps, "s:prest/s:regTrib/s:opSimpNac", "3")


NOTAS_NFSE = [
    (500, "nfse-correta", SUPORTE_TI, "2026-11-10", None, None),
    (501, "nfse-cbs-errada", SUPORTE_TI, "2026-11-10", nfse_cbs_errada, "cbs"),
    (502, "nfse-local-do-prestador", SUPORTE_TI, "2026-11-10", nfse_local_do_prestador, "local"),
    (503, "nfse-indicador-de-imovel", SUPORTE_TI, "2026-11-10", nfse_indicador_de_imovel, "indicador"),
    (504, "nfse-obra-sem-reducao", OBRA_SEM_REDUCAO, "2026-11-10", None, "classificacao"),
    (505, "nfse-desconto-fora-da-base", dict(SUPORTE_TI, vDesc="100.00", base_sem_desconto=True), "2026-11-10",
     None, "desconto"),
    (506, "nfse-um-centavo", SUPORTE_TI, "2026-11-10", nfse_um_centavo, "centavo"),
    (507, "nfse-total-nao-fecha", SUPORTE_TI, "2026-11-10", nfse_total_nao_fecha, "total"),
    (508, "nfse-fora-do-leiaute", SUPORTE_TI, "2026-11-10", nfse_fora_de_ordem, "leiaute"),
    (509, "nfse-prestador-do-simples", SUPORTE_TI, "2026-11-10", nfse_prestador_do_simples, "manual"),
    (510, "nfse-correta-2027-simulada", SUPORTE_TI, "2027-03-10", None, None),
]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--carga", type=int, default=0, help="cópias da nota correta para o teste de carga")
    args = parser.parse_args()

    SAIDA.mkdir(parents=True, exist_ok=True)
    manifesto = {}
    for numero, nome, itens, emissao, erro, causa in NOTAS:
        arvore, inf = montar(numero, itens, emissao)
        if erro:
            erro(inf)
        arquivo = f"nota-{numero}-{nome}.xml"
        gravar(arvore, SAIDA / arquivo, NFE)
        manifesto[arquivo] = causa
    for numero, nome, servico, competencia, erro, causa in NOTAS_NFSE:
        arvore, inf, dps = montar_nfse(numero, servico, competencia)
        if erro:
            erro(inf, dps)
        arquivo = f"nota-{numero}-{nome}.xml"
        gravar(arvore, SAIDA / arquivo, NFSE)
        manifesto[arquivo] = causa
    (SAIDA / "manifesto.json").write_text(json.dumps(manifesto, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(NOTAS)} NF-e e {len(NOTAS_NFSE)} NFS-e sintéticas em {SAIDA}")

    if args.carga:
        CARGA.mkdir(parents=True, exist_ok=True)
        arvore, inf = montar(20000, [NOTEBOOK, ARROZ, NOTEBOOK, ARROZ, NOTEBOOK])
        nnf = inf.find("n:ide/n:nNF", NS)
        for i in range(args.carga):
            nnf.text = str(20000 + i)
            gravar(arvore, CARGA / f"carga-{i:05d}.xml", NFE)
        CARGA_NFSE.mkdir(parents=True, exist_ok=True)
        arvore, inf, _ = montar_nfse(30000, SUPORTE_TI)
        nnfse = inf.find("s:nNFSe", NS)
        for i in range(args.carga):
            nnfse.text = str(30000 + i)
            gravar(arvore, CARGA_NFSE / f"carga-nfse-{i:05d}.xml", NFSE)
        print(f"{args.carga} NF-e (5 itens) em {CARGA} e {args.carga} NFS-e em {CARGA_NFSE}")


if __name__ == "__main__":
    main()
