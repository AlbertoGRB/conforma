import { DOMParser } from "@xmldom/xmldom";
import { SignedXml } from "xml-crypto";
import { prepararEntrada } from "./entrada-segura.ts";
import type { SituacaoAssinatura } from "./tipos.ts";

const NS_DSIG = "http://www.w3.org/2000/09/xmldsig#";
const NOMES_DO_DOCUMENTO = ["infNFe", "infNFSe"];

type Elemento = ReturnType<DOMParser["parseFromString"]>["documentElement"];

function elementosFilhos(pai: NonNullable<Elemento>): NonNullable<Elemento>[] {
  const lista: NonNullable<Elemento>[] = [];
  for (let i = 0; i < pai.childNodes.length; i++) {
    const no = pai.childNodes[i];
    if (no && no.nodeType === 1) lista.push(no as NonNullable<Elemento>);
  }
  return lista;
}

function acharInf(raiz: NonNullable<Elemento>): NonNullable<Elemento> | null {
  const fila = [raiz];
  for (let nivel = 0; nivel < 3; nivel++) {
    const proximos: NonNullable<Elemento>[] = [];
    for (const no of fila) {
      if (NOMES_DO_DOCUMENTO.includes(no.localName ?? "")) return no;
      proximos.push(...elementosFilhos(no));
    }
    fila.splice(0, fila.length, ...proximos);
  }
  return null;
}

function idRepetido(raiz: NonNullable<Elemento>, id: string): boolean {
  let achados = 0;
  const pilha = [raiz];
  while (pilha.length > 0) {
    const no = pilha.pop()!;
    for (let i = 0; i < no.attributes.length; i++) {
      const atributo = no.attributes[i];
      if (atributo && /^id$/i.test(atributo.localName ?? "") && atributo.value === id) achados++;
    }
    pilha.push(...elementosFilhos(no));
  }
  return achados > 1;
}

/**
 * Confere a XMLDSig contra o certificado que vem no próprio XML. A cadeia ICP-Brasil fica para a spec 010.
 * A assinatura só vale se for irmã do `infNFe`/`infNFSe` e se uma das referências apontar para o Id dele:
 * assim uma assinatura copiada de outra nota ou um bloco assinado escondido em outro lugar não passam.
 */
export function conferirAssinatura(xml: string | Uint8Array): SituacaoAssinatura {
  const entrada = prepararEntrada(xml);
  if ("recusa" in entrada) return "invalida";
  try {
    const documento = new DOMParser({
      onError: (nivel) => nivel !== "warning" && erroDeParse(),
    }).parseFromString(entrada.texto, "text/xml");
    const raiz = documento.documentElement;
    if (!raiz) return "invalida";
    const inf = acharInf(raiz);
    const pai = inf?.parentNode as Elemento | null | undefined;
    if (!inf || !pai) return "invalida";
    const assinaturas = elementosFilhos(pai).filter(
      (no) => no.localName === "Signature" && no.namespaceURI === NS_DSIG,
    );
    if (assinaturas.length === 0) return "ausente";
    const id = inf.getAttribute("Id");
    if (assinaturas.length !== 1 || !id || idRepetido(raiz, id)) return "invalida";

    const assinatura = assinaturas[0]!;
    const referencias = Array.from(assinatura.getElementsByTagNameNS(NS_DSIG, "Reference"));
    if (!referencias.some((referencia) => referencia.getAttribute("URI") === `#${id}`))
      return "invalida";

    const conferidor = new SignedXml({ getCertFromKeyInfo: SignedXml.getCertFromKeyInfo });
    conferidor.loadSignature(assinatura as unknown as Parameters<SignedXml["loadSignature"]>[0]);
    return conferidor.checkSignature(entrada.texto) ? "valida" : "invalida";
  } catch {
    return "invalida";
  }
}

function erroDeParse(): never {
  throw new Error("xml_malformado");
}
