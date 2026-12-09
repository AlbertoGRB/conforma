"""Prova do motor (spike, não é código de produto).

Lê NF-e e NFC-e (modelos 55 e 65) e NFS-e do padrão nacional de uma pasta, recalcula
CBS e IBS no motor da Receita e aponta a causa de cada diferença.

Lê só campos fiscais. Nome, CPF, endereço e telefone nunca são lidos nem impressos.

Uso: python -I conferir.py <pasta> [--threads 8] [--json saida.json]
"""
import argparse
import json
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path

MOTOR = "http://localhost:8080/api/calculadora"
NFE = "http://www.portalfiscal.inf.br/nfe"
NFSE = "http://www.sped.fazenda.gov.br/nfse"
NS = {"n": NFE, "s": NFSE}
TAMANHO_MAXIMO = 5 * 1024 * 1024
TPDOC_NFSE = 91
ZERO = Decimal("0")
CENTAVO = Decimal("0.01")
UF = {"11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO",
      "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL",
      "28": "SE", "29": "BA", "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR",
      "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF"}

CAUSAS = {
    "leiaute": "XML fora do leiaute",
    "grupo": "Grupo IBS/CBS ausente",
    "classificacao": "Classificação incompatível ou ausente",
    "indicador": "Indicador de operação incompatível com o serviço",
    "local": "Local de incidência do IBS diferente",
    "manual": "Conferir à mão",
    "base": "Base de cálculo diferente",
    "desconto": "Desconto fora da base",
    "esfera": "IBS na esfera errada (UF × município)",
    "cbs": "CBS diferente",
    "ibs": "IBS diferente",
    "centavo": "Arredondamento de 1 centavo",
    "total": "Total não fecha",
}

# Onde a NFS-e guarda o município de cada local de incidência (tabela locais-incidencia do motor).
# 7 (trecho de via) é proporcional entre entes e fica para conferência manual.
DPS = "s:DPS/s:infDPS/"
MUNICIPIO_DO_LOCAL = {
    1: [DPS + "s:IBSCBS/s:dest/s:end/s:endNac/s:cMun", DPS + "s:toma/s:end/s:endNac/s:cMun"],
    2: [DPS + "s:toma/s:end/s:endNac/s:cMun"],
    3: ["s:emit/s:enderNac/s:cMun", DPS + "s:prest/s:end/s:endNac/s:cMun"],
    4: [DPS + "s:serv/s:locPrest/s:cLocPrestacao"],
    5: [DPS + "s:serv/s:atvEvento//s:cMun"],
    6: [DPS + "s:serv/s:obra//s:cMun"],
}


def chamar(caminho, corpo=None, tipo="application/json", cru=False):
    """POST quando há corpo, GET quando não há."""
    dados = None if corpo is None else corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode()
    pedido = urllib.request.Request(MOTOR + caminho, data=dados, headers={"Content-Type": tipo})
    inicio = time.perf_counter()
    try:
        with urllib.request.urlopen(pedido, timeout=30) as resposta:
            status, texto = resposta.status, resposta.read()
    except urllib.error.HTTPError as erro:
        status, texto = erro.code, erro.read()
    duracao = time.perf_counter() - inicio
    if cru:
        return status, texto, duracao
    return status, json.loads(texto or b"null", parse_float=Decimal), duracao


def brl(valor):
    if valor is None:
        return "—"
    return "R$ " + f"{valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def pct(valor):
    return "—" if valor is None else f"{valor:.2f}%".replace(".", ",")


def num(no, caminho):
    el = None if no is None else no.find(caminho, NS)
    return Decimal(el.text) if el is not None and el.text else None


def txt(no, caminho):
    el = None if no is None else no.find(caminho, NS)
    return el.text if el is not None else None


def texto_erro(corpo):
    if isinstance(corpo, dict):
        erros = corpo.get("errors") or []
        if erros:
            return "; ".join(f"{e.get('code')}: {e.get('detail')}" for e in erros)[:300]
        return str(corpo.get("detail") or corpo.get("title") or corpo)[:300]
    return str(corpo)[:300]


def ler_nfe(raiz):
    inf = raiz.find(".//n:infNFe", NS)
    ide = inf.find("n:ide", NS)
    nota = {
        "modelo": txt(ide, "n:mod"),
        "numero": txt(ide, "n:nNF"),
        "emissao": txt(ide, "n:dhEmi"),
        "municipio": txt(ide, "n:cMunFG"),
        "uf": UF.get(txt(ide, "n:cUF")),
        "itens": [],
    }
    for det in inf.findall("n:det", NS):
        prod, imp = det.find("n:prod", NS), det.find("n:imposto", NS)
        ibs = imp.find("n:IBSCBS", NS)
        g = None if ibs is None else ibs.find("n:gIBSCBS", NS)
        componentes = {c: num(prod, f"n:{c}") or ZERO for c in ("vProd", "vFrete", "vSeg", "vOutro", "vDesc")}
        componentes.update(
            vICMS=num(imp, "n:ICMS/*/n:vICMS") or ZERO,
            vFCP=num(imp, "n:ICMS/*/n:vFCP") or ZERO,
            vPIS=num(imp, "n:PIS/*/n:vPIS") or ZERO,
            vCOFINS=num(imp, "n:COFINS/*/n:vCOFINS") or ZERO,
        )
        nota["itens"].append({
            "n": int(det.get("nItem")),
            "ncm": txt(prod, "n:NCM"),
            "quantidade": num(prod, "n:qTrib") or num(prod, "n:qCom"),
            "unidade": txt(prod, "n:uTrib") or txt(prod, "n:uCom"),
            "componentes": componentes,
            "cst": txt(ibs, "n:CST"),
            "cClassTrib": txt(ibs, "n:cClassTrib"),
            "declarado": None if g is None else {
                "vBC": num(g, "n:vBC"),
                "pIBSUF": num(g, "n:gIBSUF/n:pIBSUF"), "vIBSUF": num(g, "n:gIBSUF/n:vIBSUF"),
                "pIBSMun": num(g, "n:gIBSMun/n:pIBSMun"), "vIBSMun": num(g, "n:gIBSMun/n:vIBSMun"),
                "vIBS": num(g, "n:vIBS"),
                "pCBS": num(g, "n:gCBS/n:pCBS"), "vCBS": num(g, "n:gCBS/n:vCBS"),
            },
        })
    tot = inf.find("n:total/n:IBSCBSTot", NS)
    nota["total_declarado"] = None if tot is None else {
        "vBC": num(tot, "n:vBCIBSCBS"), "vIBS": num(tot, "n:gIBS/n:vIBS"), "vCBS": num(tot, "n:gCBS/n:vCBS"),
    }
    return nota


def comparar(item, objeto, achar):
    n = item["n"]
    if objeto is None:
        achar(n, "manual", "o motor não devolveu este item")
        return
    if objeto["estadoItem"] not in ("CALCULADO", "CALCULO_SIMULADO"):
        for erro in objeto.get("erros") or [{"code": objeto["estadoItem"], "detail": ""}]:
            campo = (erro.get("pointer") or "").rsplit("/", 1)[-1]
            causa = "classificacao" if campo in ("ncm", "nbs", "cst", "cClassTrib") else "manual"
            achar(n, causa, f"{erro.get('code')}: {erro.get('detail')}")
        return
    g = objeto["tribCalc"]["IBSCBS"]["gIBSCBS"]
    motor = {
        "pIBSUF": Decimal(g["gIBSUF"]["pIBSUF"]), "vIBSUF": Decimal(g["gIBSUF"]["vIBSUF"]),
        "pIBSMun": Decimal(g["gIBSMun"]["pIBSMun"]), "vIBSMun": Decimal(g["gIBSMun"]["vIBSMun"]),
        "vIBS": Decimal(g["vIBS"]),
        "pCBS": Decimal(g["gCBS"]["pCBS"]), "vCBS": Decimal(g["gCBS"]["vCBS"]),
    }
    d = item["declarado"]

    if (d["pIBSUF"], d["pIBSMun"]) != (motor["pIBSUF"], motor["pIBSMun"]):
        trocada = d["pIBSUF"] == motor["pIBSMun"] and d["pIBSMun"] == motor["pIBSUF"]
        achar(n, "esfera" if trocada else "ibs",
              f"IBS estadual {pct(d['pIBSUF'])} e municipal {pct(d['pIBSMun'])}; "
              f"o motor usa {pct(motor['pIBSUF'])} e {pct(motor['pIBSMun'])}")
    else:
        for campo in ("vIBSUF", "vIBSMun", "vIBS"):
            if d[campo] != motor[campo]:
                diferenca = abs((d[campo] or ZERO) - motor[campo])
                achar(n, "centavo" if diferenca == CENTAVO else "ibs",
                      f"{campo} declarado {brl(d[campo])}, motor {brl(motor[campo])}")
                break

    if d["pCBS"] != motor["pCBS"] or d["vCBS"] != motor["vCBS"]:
        diferenca = abs((d["vCBS"] or ZERO) - motor["vCBS"])
        mesma_aliquota = d["pCBS"] == motor["pCBS"]
        achar(n, "centavo" if mesma_aliquota and diferenca == CENTAVO else "cbs",
              f"CBS declarada {brl(d['vCBS'])} ({pct(d['pCBS'])}), motor {brl(motor['vCBS'])} ({pct(motor['pCBS'])})")


def validar_leiaute(tipo, bruto, resultado, achar):
    status, corpo, duracao = chamar(f"/xml/validate?tipo={tipo}&subtipo=nota", bruto, "application/xml")
    resultado["chamadas"].append(duracao)
    if status != 200 or corpo is not True:
        achar(None, "leiaute", texto_erro(corpo))


def conferir_base(item, esperada, achar):
    declarada = item["declarado"]["vBC"]
    esperada = Decimal(esperada).quantize(CENTAVO)
    if esperada != declarada:
        desconto = item["desconto"]
        causa = "desconto" if desconto > 0 and declarada - esperada == desconto else "base"
        achar(item["n"], causa, f"base declarada {brl(declarada)}, motor {brl(esperada)}")


def conferir_nfe(raiz, bruto, resultado, achar):
    nota = ler_nfe(raiz)
    ano = int(nota["emissao"][:4])
    resultado.update(numero=nota["numero"], modelo=nota["modelo"], itens=len(nota["itens"]), simulado=ano >= 2027)
    validar_leiaute("nfce" if nota["modelo"] == "65" else "nfe", bruto, resultado, achar)

    entradas, conferidos = [], []
    for item in nota["itens"]:
        d = item["declarado"]
        if d is None or d["vBC"] is None:
            achar(item["n"], "grupo", "o item não traz o grupo IBSCBS")
            continue
        c = item["componentes"]
        item["desconto"] = c["vDesc"]
        status, base, duracao = chamar("/base-calculo/base-calculo-unificada", {
            "anoFatoGerador": ano, "tipoDocumento": int(nota["modelo"]), "natureza": "bem",
            **{k: float(v) for k, v in c.items()}, "vIS": 0,
        })
        resultado["chamadas"].append(duracao)
        if status == 200:
            conferir_base(item, base["baseRG"], achar)
        else:
            achar(item["n"], "manual", f"base: motor respondeu HTTP {status}: {texto_erro(base)}")

        entrada = {
            "numero": item["n"], "ncm": item["ncm"], "cst": item["cst"], "cClassTrib": item["cClassTrib"],
            "baseCalculo": float(d["vBC"]), "quantidade": float(item["quantidade"] or 0), "unidade": item["unidade"],
        }
        if ano >= 2027:
            entrada["aliquotasNominais"] = {
                "cbs": float(d["pCBS"] or 0), "ibsEstadual": float(d["pIBSUF"] or 0), "ibsMunicipal": float(d["pIBSMun"] or 0),
            }
        entradas.append(entrada)
        conferidos.append(item)

    if entradas:
        status, resposta, duracao = chamar("/observabilidade/regime-geral", {
            "id": f"prova-{nota['numero']}", "versao": "1.0.0", "dhFatoGerador": nota["emissao"],
            "municipio": int(nota["municipio"]), "uf": nota["uf"], "tpDoc": int(nota["modelo"]), "itens": entradas,
        })
        resultado["chamadas"].append(duracao)
        if status != 200:
            achar(None, "manual", f"motor respondeu HTTP {status}: {texto_erro(resposta)}")
        else:
            por_item = {o["nObj"]: o for o in resposta["objetos"]}
            for item in conferidos:
                comparar(item, por_item.get(item["n"]), achar)

    total = nota["total_declarado"]
    if total is None:
        achar(None, "total", "a nota não traz o total IBSCBSTot")
    else:
        com_grupo = [i for i in nota["itens"] if i["declarado"]]
        for campo, rotulo in (("vBC", "base"), ("vCBS", "CBS"), ("vIBS", "IBS")):
            soma = sum((i["declarado"][campo] or ZERO for i in com_grupo), ZERO)
            if total[campo] != soma:
                achar(None, "total", f"total de {rotulo} declarado {brl(total[campo])}, soma dos itens {brl(soma)}")


def conferir_indicador_e_local(inf, dps, ib_dps, local_declarado, competencia, resultado, achar):
    """Confere o trio indicador × classificação × NBS e, se ele vale, o município de incidência."""
    nbs = txt(dps, "s:serv/s:cServ/s:cNBS")
    indicador = txt(ib_dps, "s:cIndOp")
    classificacao = txt(ib_dps, "s:valores/s:trib/s:gIBSCBS/s:cClassTrib")
    status, validacao, duracao = chamar("/nfse/indicador-operacao/validate", {
        "cIndOp": indicador, "cClassTrib": classificacao, "nbs": nbs, "dataOcorrenciaFatoGerador": competencia,
    })
    resultado["chamadas"].append(duracao)
    if status != 200:
        achar(1, "manual", f"indicador: motor respondeu HTTP {status}: {texto_erro(validacao)}")
        return
    filtro = urllib.parse.urlencode({"dataOcorrenciaFatoGerador": competencia, "nbs": nbs})
    if not validacao["valido"]:
        status, validos, duracao = chamar(f"/nfse/indicador-operacao?{filtro}")
        resultado["chamadas"].append(duracao)
        indicadores = [i["cIndOp"] for i in validos] if status == 200 else []
        if indicador not in indicadores:
            achar(1, "indicador", f"cIndOp {indicador} não serve para o NBS {nbs}; válidos: {', '.join(indicadores) or 'nenhum'}")
            return
        filtro_classe = urllib.parse.urlencode({"nbs": nbs, "data": competencia})
        status, classes, duracao = chamar(f"/nfse/situacoes-classificacoes-tributarias?{filtro_classe}")
        resultado["chamadas"].append(duracao)
        admitidas = [c["codigoClassificacaoTributaria"] for c in classes] if status == 200 else []
        achar(1, "classificacao", f"cClassTrib {classificacao} não é admitida para o NBS {nbs} com o cIndOp {indicador}; "
                                  f"admitidas: {', '.join(admitidas) or 'nenhuma listada'}")
        return

    filtro_local = urllib.parse.urlencode({"cIndOp": indicador, "dataOcorrenciaFatoGerador": competencia})
    status, local, duracao = chamar(f"/nfse/local-operacao?{filtro_local}")
    resultado["chamadas"].append(duracao)
    if status != 200:
        achar(1, "manual", f"local: motor respondeu HTTP {status}: {texto_erro(local)}")
        return
    esperado = next((m for c in MUNICIPIO_DO_LOCAL.get(local["codigoLocalIncidencia"], []) if (m := txt(inf, c))), None)
    if esperado is None:
        achar(1, "manual", f"local de incidência \"{local['localIncidencia']}\" não pôde ser lido da nota")
    elif esperado != local_declarado:
        achar(1, "local", f"IBS declarado para o município {local_declarado}; pelo cIndOp {indicador} "
                          f"({local['localIncidencia']}) o município é {esperado}")


def conferir_nfse(raiz, bruto, resultado, achar):
    inf = raiz.find(".//s:infNFSe", NS)
    dps = inf.find("s:DPS/s:infDPS", NS)
    ib_nota = inf.find("s:IBSCBS", NS)
    ib_dps = None if dps is None else dps.find("s:IBSCBS", NS)
    competencia = txt(dps, "s:dCompet")
    ano = int(competencia[:4])
    resultado.update(numero=txt(inf, "s:nNFSe"), modelo="NFS-e", itens=1, simulado=ano >= 2027)
    validar_leiaute("nfse", bruto, resultado, achar)

    if ib_nota is None or ib_dps is None or num(ib_nota, "s:valores/s:vBC") is None:
        achar(1, "grupo", "a NFS-e não traz o grupo IBSCBS")
        return
    opcao = txt(dps, "s:prest/s:regTrib/s:opSimpNac")
    if opcao != "1":
        achar(1, "manual", f"prestador do Simples (opSimpNac {opcao}): o motor do Simples ainda só cobre NF-e e NFC-e")
        return

    # A NFS-e tem um serviço só: o IBS do item é a soma de estado e município, e o vIBSTot
    # declarado é conferido à parte, para um total errado não virar duas pendências.
    estado = num(ib_nota, "s:totCIBS/s:gIBS/s:gIBSUFTot/s:vIBSUF")
    municipio_ibs = num(ib_nota, "s:totCIBS/s:gIBS/s:gIBSMunTot/s:vIBSMun")
    item = {
        "n": 1,
        "desconto": num(dps, "s:valores/s:vDescCondIncond/s:vDescIncond") or ZERO,
        "declarado": {
            "vBC": num(ib_nota, "s:valores/s:vBC"),
            "pIBSUF": num(ib_nota, "s:valores/s:uf/s:pIBSUF"), "vIBSUF": estado,
            "pIBSMun": num(ib_nota, "s:valores/s:mun/s:pIBSMun"), "vIBSMun": municipio_ibs,
            "vIBS": (estado or ZERO) + (municipio_ibs or ZERO),
            "pCBS": num(ib_nota, "s:valores/s:fed/s:pCBS"),
            "vCBS": num(ib_nota, "s:totCIBS/s:gCBS/s:vCBS"),
        },
    }
    d = item["declarado"]
    ibs_total = num(ib_nota, "s:totCIBS/s:gIBS/s:vIBSTot")
    local_declarado = txt(ib_nota, "s:cLocalidadeIncid")
    conferir_indicador_e_local(inf, dps, ib_dps, local_declarado, competencia, resultado, achar)

    status, base, duracao = chamar("/base-calculo/base-calculo-unificada-nfse", {
        "anoFatoGerador": ano, "opSimpNac": 1, "situacao": "comum",
        "vServ": float(num(dps, "s:valores/s:vServPrest/s:vServ") or ZERO),
        "vDescIncond": float(item["desconto"]),
        "vISSQN": float(num(inf, "s:valores/s:vISSQN") or ZERO),
        "vPIS": float(num(dps, "s:valores/s:trib/s:tribFed/s:piscofins/s:vPis") or ZERO),
        "vCOFINS": float(num(dps, "s:valores/s:trib/s:tribFed/s:piscofins/s:vCofins") or ZERO),
    })
    resultado["chamadas"].append(duracao)
    if status == 200 and base.get("baseRG") is not None:
        conferir_base(item, base["baseRG"], achar)
    else:
        achar(1, "manual", f"base: motor respondeu HTTP {status}: {texto_erro(base)}")

    entrada = {
        "numero": 1, "nbs": txt(dps, "s:serv/s:cServ/s:cNBS"),
        "cst": txt(ib_dps, "s:valores/s:trib/s:gIBSCBS/s:CST"),
        "cClassTrib": txt(ib_dps, "s:valores/s:trib/s:gIBSCBS/s:cClassTrib"),
        "baseCalculo": float(d["vBC"]), "quantidade": 1, "unidade": "UN",
    }
    if ano >= 2027:
        entrada["aliquotasNominais"] = {
            "cbs": float(d["pCBS"] or 0), "ibsEstadual": float(d["pIBSUF"] or 0), "ibsMunicipal": float(d["pIBSMun"] or 0),
        }
    municipio = local_declarado or txt(inf, "s:cLocIncid")
    corpo = {
        "id": f"prova-nfse-{resultado['numero']}", "versao": "1.0.0", "dhFatoGerador": f"{competencia}T00:00:00-03:00",
        "municipio": int(municipio), "uf": UF.get(municipio[:2]), "tpDoc": TPDOC_NFSE, "itens": [entrada],
    }
    ente = txt(ib_dps, "s:tpEnteGov")
    if ente:
        corpo["gCompraGov"] = {"tpEnteGov": int(ente), "tpOperGov": int(txt(ib_dps, "s:tpOper") or 1)}
    status, resposta, duracao = chamar("/observabilidade/regime-geral", corpo)
    resultado["chamadas"].append(duracao)
    if status != 200:
        achar(1, "manual", f"motor respondeu HTTP {status}: {texto_erro(resposta)}")
    else:
        comparar(item, next(iter(resposta["objetos"]), None), achar)

    if ibs_total != d["vIBS"]:
        achar(None, "total", f"IBS total declarado {brl(ibs_total)}, soma de estado e município {brl(d['vIBS'])}")


def conferir_nota(caminho):
    inicio = time.perf_counter()
    resultado = {"arquivo": caminho.name, "achados": [], "chamadas": []}

    def achar(item, causa, detalhe):
        resultado["achados"].append({"item": item, "causa": causa, "detalhe": detalhe})

    bruto = caminho.read_bytes()
    try:
        raiz = ET.fromstring(bruto) if len(bruto) <= TAMANHO_MAXIMO else None
    except ET.ParseError:
        raiz = None
    if raiz is not None and raiz.find(".//s:infNFSe", NS) is not None:
        conferir_nfse(raiz, bruto, resultado, achar)
    elif raiz is not None and raiz.find(".//n:infNFe", NS) is not None:
        conferir_nfe(raiz, bruto, resultado, achar)
    else:
        achar(None, "leiaute", "não é uma NF-e, NFC-e ou NFS-e legível")
    resultado["tempo"] = time.perf_counter() - inicio
    return resultado


def percentil(valores, p):
    ordenados = sorted(valores)
    return ordenados[min(len(ordenados) - 1, int(round(p / 100 * (len(ordenados) - 1))))]


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Confere CBS e IBS de NF-e, NFC-e e NFS-e no motor da Receita")
    parser.add_argument("pasta")
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--json")
    args = parser.parse_args()

    pasta = Path(args.pasta)
    arquivos = sorted(pasta.glob("*.xml"))
    if not arquivos:
        sys.exit(f"nenhum .xml em {pasta}")

    inicio = time.perf_counter()
    with ThreadPoolExecutor(args.threads) as executor:
        resultados = list(executor.map(conferir_nota, arquivos))
    duracao = time.perf_counter() - inicio

    sem_pendencia = [r for r in resultados if not r["achados"]]
    notas_por_causa = Counter(c for r in resultados for c in {a["causa"] for a in r["achados"]})
    chamadas = [t for r in resultados for t in r["chamadas"]]
    tempos_nota = [r["tempo"] for r in resultados]
    simuladas = sum(1 for r in resultados if r.get("simulado"))
    por_modelo = Counter({"55": "NF-e", "65": "NFC-e"}.get(r.get("modelo"), r.get("modelo") or "ilegível") for r in resultados)

    print(f"Notas lidas: {len(resultados)} ({', '.join(f'{q} {m}' for m, q in por_modelo.most_common())}) · "
          f"sem pendência: {len(sem_pendencia)} ({100 * len(sem_pendencia) / len(resultados):.1f}%) · "
          f"com número simulado (2027+): {simuladas}")
    if notas_por_causa:
        print("\nPendências por causa (notas):")
        for causa, quantidade in notas_por_causa.most_common():
            print(f"  {quantidade:>5}  {CAUSAS[causa]}")

    if len(resultados) <= 30:
        print("\nNota a nota:")
        for r in resultados:
            print(f"  {r['arquivo']}  nº {r.get('numero', '—')}  itens {r.get('itens', '—')}")
            for a in r["achados"]:
                onde = f"item {a['item']}" if a["item"] else "nota"
                print(f"      · {CAUSAS[a['causa']]} ({onde}): {a['detalhe']}")
            if not r["achados"]:
                print("      · sem pendência")

    print(f"\nDesempenho: {len(resultados)} notas em {duracao:.2f} s com {args.threads} threads "
          f"= {len(resultados) / duracao:.1f} notas/s")
    print(f"  por nota: mediana {statistics.median(tempos_nota) * 1000:.0f} ms, p95 {percentil(tempos_nota, 95) * 1000:.0f} ms")
    print(f"  {len(chamadas)} chamadas ao motor: mediana {statistics.median(chamadas) * 1000:.1f} ms, "
          f"p95 {percentil(chamadas, 95) * 1000:.1f} ms, máx {max(chamadas) * 1000:.1f} ms")

    manifesto = pasta / "manifesto.json"
    if manifesto.exists():
        esperado = json.loads(manifesto.read_text(encoding="utf-8"))
        acertos, erros = 0, []
        for r in resultados:
            achadas = {a["causa"] for a in r["achados"]}
            alvo = esperado.get(r["arquivo"])
            if achadas == ({alvo} if alvo else set()):
                acertos += 1
            else:
                erros.append(f"{r['arquivo']}: esperado {alvo or 'nenhuma'}, achado {sorted(achadas) or 'nenhuma'}")
        print(f"\nGabarito: {acertos}/{len(resultados)} notas com exatamente a causa esperada")
        for linha in erros:
            print(f"  ✗ {linha}")

    if args.json:
        Path(args.json).write_text(json.dumps(resultados, ensure_ascii=False, indent=1, default=str), encoding="utf-8")


if __name__ == "__main__":
    main()
