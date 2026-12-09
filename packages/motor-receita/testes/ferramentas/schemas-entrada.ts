import { z } from "zod";

// Schemas de ENTRADA do corpus. Valem para conferir o tipo de cada campo (dinheiro em texto,
// inteiros como número). Ficam abertos a campos extras porque as entradas oficiais incluem
// casos feitos para o motor recusar.

const decimal = z.string().regex(/^-?\d+(\.\d+)?$/);
const opcionalDecimal = decimal.nullish();

const itemRegime = z.looseObject({
  numero: z.number().int(),
  ncm: z.string().nullish(),
  nbs: z.string().nullish(),
  cst: z.string().nullish(),
  cClassTrib: z.string().nullish(),
  baseCalculo: opcionalDecimal,
  quantidade: opcionalDecimal,
  unidade: z.string().nullish(),
});

export const entradaRegimeGeral = z.looseObject({
  itens: z.array(itemRegime),
  municipio: z.number().int().nullish(),
  tpDoc: z.number().int().nullish(),
});

export const entradaBaseNfe = z.looseObject({
  anoFatoGerador: z.number().int(),
  tipoDocumento: z.number().int(),
  natureza: z.string(),
  vProd: opcionalDecimal,
  vDesc: opcionalDecimal,
  vIS: opcionalDecimal,
});

export const entradaBaseNfse = z.looseObject({
  anoFatoGerador: z.number().int(),
  opSimpNac: z.union([z.number().int(), z.string()]),
  situacao: z.string(),
  vServ: opcionalDecimal,
  vDescIncond: opcionalDecimal,
  vISSQN: opcionalDecimal,
});

export const entradaSimples = z.strictObject({
  id: z.string(),
  versao: z.string(),
  data: z.string(),
  tpDoc: z.string(),
  CRT: z.string(),
  tpRegimeIBSCBS: z.string().nullish(),
  tpEnteGov: z.string().nullish(),
  itens: z.array(
    z.strictObject({
      numero: z.number().int(),
      cAtivSN: z.string().nullish(),
      cClassTrib: z.string(),
      nbs: z.string().nullish(),
      ncm: z.string().nullish(),
      baseCalculo: decimal,
      valorImpostoSeletivo: decimal.nullish(), // o caso VSN-003 omite de propósito
      pIBSSN: opcionalDecimal,
      pCBSSN: opcionalDecimal,
    }),
  ),
});

export const entradaXml = z.string().min(1);
export const entradaIndicador = z.looseObject({
  cIndOp: z.string(),
  cClassTrib: z.string(),
  nbs: z.string(),
  dataOcorrenciaFatoGerador: z.string(),
});

export function schemaDaRota(rota: string): z.ZodType | undefined {
  const caminho = new URL(rota, "http://motor").pathname;
  switch (caminho) {
    case "/observabilidade/regime-geral":
      return entradaRegimeGeral;
    case "/observabilidade/simples-nacional":
      return entradaSimples;
    case "/base-calculo/base-calculo-unificada":
      return entradaBaseNfe;
    case "/base-calculo/base-calculo-unificada-nfse":
      return entradaBaseNfse;
    case "/xml/validate":
      return entradaXml;
    case "/nfse/indicador-operacao/validate":
      return entradaIndicador;
    default:
      return undefined; // GET: sem corpo
  }
}
