// Dinheiro nunca passa por number: o texto do motor entra e sai como texto.
// O JSON.parse do Node 24 entrega o texto original do número em `context.source`.

// Campos numéricos do JSON de entrada do regime regular (tipo BigDecimal no motor).
export const CAMPOS_NUMERICOS_REGIME = new Set([
  "adRem",
  "adValorem",
  "baseCalculo",
  "cbs",
  "ibsEstadual",
  "ibsMunicipal",
  "impostoInformado",
  "pCopropriedade",
  "quantidade",
  "somaAjustesLocImoveis",
  "vAjusteAplic",
  "vCOFINS",
  "vDesc",
  "vDescIncond",
  "vDescIncondTot",
  "vFCP",
  "vFCPUFDest",
  "vFrete",
  "vICMS",
  "vICMSMono",
  "vICMSUFDest",
  "vII",
  "vIS",
  "vISSQN",
  "vOutro",
  "vPIS",
  "vProd",
  "vSeg",
  "vServ",
  "vTotOper",
]);

// O Simples recebe estes campos como texto no JSON.
export const CAMPOS_TEXTO_SIMPLES = new Set([
  "baseCalculo",
  "valorImpostoSeletivo",
  "pIBSSN",
  "pCBSSN",
]);

// Campos de resposta que o motor devolve como número mesmo quando inteiros.
const CAMPOS_NUMERICOS_RESPOSTA = new Set([
  ...CAMPOS_NUMERICOS_REGIME,
  "baseRG",
  "baseIS",
  "baseSN",
]);

const DECIMAL = /^-?\d+(\.\d+)?$/;

export class ErroEntrada extends Error {
  readonly codigo: string;
  constructor(codigo: string, mensagem: string) {
    super(mensagem);
    this.codigo = codigo;
  }
}

export function ehDecimal(texto: unknown): texto is string {
  return typeof texto === "string" && DECIMAL.test(texto);
}

// Todo número com parte decimal, e os campos de dinheiro, ficam como texto.
export function lerJson(texto: string): unknown {
  return JSON.parse(texto, (chave, valor: unknown, contexto?: { source?: string }) => {
    if (typeof valor !== "number" || contexto?.source === undefined) return valor;
    if (/[.eE]/.test(contexto.source) || CAMPOS_NUMERICOS_RESPOSTA.has(chave))
      return contexto.source;
    return valor;
  });
}

// modo "numero": regime regular (dinheiro vai como número exato, via JSON.rawJSON).
// modo "texto": Simples (dinheiro vai como texto, validado).
export function serializarEntrada(entrada: unknown, modo: "numero" | "texto"): string {
  const campos = modo === "numero" ? CAMPOS_NUMERICOS_REGIME : CAMPOS_TEXTO_SIMPLES;
  return JSON.stringify(entrada, (chave, valor: unknown) => {
    if (!campos.has(chave) || valor === undefined || valor === null) return valor;
    if (typeof valor === "object") return valor; // grupo com o mesmo nome (impostoSeletivo)
    if (!ehDecimal(valor)) {
      throw new ErroEntrada(
        "VALOR_NAO_DECIMAL",
        `O campo ${chave} precisa ser um decimal em texto, como "1234.56".`,
      );
    }
    return modo === "numero" ? JSON.rawJSON(valor) : valor;
  });
}
