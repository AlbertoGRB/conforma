import {
  lerAmostra,
  renumerarNfe,
  renumerarNfse,
} from "../../packages/dominio/src/nota/amostras/ler-amostra.ts";
import { montarZip } from "../../apps/worker/src/entrada/testes/zip-falso.ts";

/*
 * O lote que a pessoa importa na demonstração: as notas sintéticas da prova do motor, em ambiente de
 * produção (a análise só olha produção), emitidas por três clientes do escritório fictício do seed.
 * Nenhum dado real.
 */

const EMITENTE_DA_AMOSTRA = "11111111000111";

const INDUSTRIA_FICTICIA = "90000004000162";
const COMERCIO_AMOSTRA = "90000005000107";
const TRANSPORTES_ENSAIO = "90000008000140";

type Nota = { nome: string; xml: string };

const emProducao = (xml: string) => xml.replace(/<tpAmb>2<\/tpAmb>/, "<tpAmb>1</tpAmb>");

function nfe(cnpj: string, numero: number, amostra: string): Nota {
  const xml = renumerarNfe(lerAmostra("sinteticas", amostra), numero);
  return {
    nome: `nfe-${cnpj}-${numero}.xml`,
    xml: emProducao(xml.replaceAll(EMITENTE_DA_AMOSTRA, cnpj)),
  };
}

function nfse(cnpj: string, numero: number, amostra: string): Nota {
  const xml = renumerarNfse(lerAmostra("sinteticas", amostra), numero);
  return {
    nome: `nfse-${cnpj}-${numero}.xml`,
    xml: emProducao(xml.replaceAll(EMITENTE_DA_AMOSTRA, cnpj)),
  };
}

/** Indústria Fictícia: seis notas com a mesma CBS errada (uma causa só), um buraco na 1009 e uma de cada erro. */
const industria: Nota[] = [
  nfe(INDUSTRIA_FICTICIA, 1001, "nota-18300-correta.xml"),
  ...[1002, 1003, 1004, 1005, 1006, 1007].map((n) =>
    nfe(INDUSTRIA_FICTICIA, n, "nota-18301-cbs-errada.xml"),
  ),
  nfe(INDUSTRIA_FICTICIA, 1008, "nota-18305-total-nao-fecha.xml"),
  nfe(INDUSTRIA_FICTICIA, 1010, "nota-18307-um-centavo.xml"),
  nfe(INDUSTRIA_FICTICIA, 1011, "nota-18302-esfera-trocada.xml"),
  nfe(INDUSTRIA_FICTICIA, 1012, "nota-18303-classificacao-incompativel.xml"),
  nfe(INDUSTRIA_FICTICIA, 1013, "nota-18304-desconto-fora-da-base.xml"),
  nfe(INDUSTRIA_FICTICIA, 1014, "nota-18306-grupo-ausente.xml"),
  nfe(INDUSTRIA_FICTICIA, 1015, "nota-18308-fora-do-leiaute.xml"),
  nfe(INDUSTRIA_FICTICIA, 1016, "nota-18300-correta.xml"),
];

/** Comércio Amostra: quase tudo certo, para o placar mostrar um cliente em dia ao lado do outro. */
const comercio: Nota[] = [
  nfe(COMERCIO_AMOSTRA, 2001, "nota-18300-correta.xml"),
  nfe(COMERCIO_AMOSTRA, 2002, "nota-18300-correta.xml"),
  nfe(COMERCIO_AMOSTRA, 2003, "nota-18300-correta.xml"),
  nfe(COMERCIO_AMOSTRA, 2004, "nota-18301-cbs-errada.xml"),
];

/** Transportes Ensaio: as NFS-e, para ver o lado a lado e gerar o DANFSe no navegador. */
const transportes: Nota[] = [
  "nota-500-nfse-correta.xml",
  "nota-501-nfse-cbs-errada.xml",
  "nota-502-nfse-local-do-prestador.xml",
  "nota-503-nfse-indicador-de-imovel.xml",
  "nota-504-nfse-obra-sem-reducao.xml",
  "nota-505-nfse-desconto-fora-da-base.xml",
  "nota-506-nfse-um-centavo.xml",
  "nota-507-nfse-total-nao-fecha.xml",
  "nota-509-nfse-prestador-do-simples.xml",
].map((amostra, i) => nfse(TRANSPORTES_ENSAIO, 3001 + i, amostra));

export function montarLoteDeDemonstracao(): Buffer {
  return montarZip(
    [...industria, ...comercio, ...transportes].map((n) => ({
      nome: n.nome,
      dados: Buffer.from(n.xml),
    })),
  );
}
