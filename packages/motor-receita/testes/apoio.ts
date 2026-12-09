import type { Dependencias } from "../src/index.ts";

export const URL_REGIME = "http://regime.teste";
export const URL_SIMPLES = "http://simples.teste";

export const VERSAO_REGIME = {
  ambiente: "offline",
  dataVersaoDb: "2026-11-09",
  descricaoVersaoApp: "1.7.2",
  descricaoVersaoDb: "texto",
  versaoApp: "1.7.2",
  versaoDb: "V0073",
};

export const VERSAO_SIMPLES = {
  versaoApp: "1.0.2",
  versaoDb: "V0073",
  descricaoVersaoDb: "texto",
  dataVersaoDb: "2026-11-09",
  arquivoDb: "calculadora-pro.db",
  ambiente: "offline",
};

export interface Chamada {
  url: string;
  metodo: string;
  corpo: string | undefined;
  cabecalhos: Record<string, string>;
}

export type Resposta = { status: number; corpo: string; tipo?: string } | Error;
export type Roteador = (chamada: Chamada, indice: number) => Resposta | Promise<Resposta>;

export function resposta(status: number, corpo: unknown, tipo = "application/json"): Resposta {
  return { status, corpo: typeof corpo === "string" ? corpo : JSON.stringify(corpo), tipo };
}

// Fetch simulado: o roteador decide a resposta de cada chamada; a rota de versão responde sozinha.
export function fetchSimulado(rotear: Roteador) {
  const chamadas: Chamada[] = [];
  const impl: typeof fetch = async (entrada, init) => {
    const url = String(entrada);
    const chamada: Chamada = {
      url,
      metodo: init?.method ?? "GET",
      corpo: typeof init?.body === "string" ? init.body : undefined,
      cabecalhos: Object.fromEntries(new Headers(init?.headers).entries()),
    };
    let r: Resposta;
    if (url === `${URL_REGIME}/api/calculadora/dados-abertos/versao`) {
      r = resposta(200, VERSAO_REGIME);
    } else if (url === `${URL_SIMPLES}/api/versao`) {
      r = resposta(200, VERSAO_SIMPLES);
    } else {
      chamadas.push(chamada);
      r = await rotear(chamada, chamadas.length - 1);
    }
    if (r instanceof Error) throw r;
    return new Response(r.corpo, {
      status: r.status,
      headers: { "content-type": r.tipo ?? "application/json" },
    });
  };
  return { fetch: impl, chamadas };
}

export function dependenciasDeTeste(
  fetchImpl: typeof fetch,
  extra: Partial<Dependencias> = {},
): { deps: Dependencias; logs: string[]; esperas: number[] } {
  const logs: string[] = [];
  const esperas: number[] = [];
  const deps: Dependencias = {
    fetch: fetchImpl,
    espera: async (ms) => {
      esperas.push(ms);
    },
    agora: () => 0,
    registrar: (linha) => logs.push(JSON.stringify(linha)),
    ...extra,
  };
  return { deps, logs, esperas };
}

export const CONFIG = {
  regimeUrl: URL_REGIME,
  simplesUrl: URL_SIMPLES,
  timeoutMs: 10_000,
  concorrencia: 8,
};

export const OPERACAO_REGIME = {
  id: "t1",
  versao: "1.0.0",
  dhFatoGerador: "2026-11-10T10:00:00-03:00",
  municipio: 3550308,
  uf: "SP",
  tpDoc: 55,
  itens: [
    {
      numero: 1,
      ncm: "84713012",
      cst: "000",
      cClassTrib: "000001",
      baseCalculo: "1000.00",
      quantidade: "2.0",
      unidade: "UN",
    },
  ],
};

export const OPERACAO_SIMPLES = {
  id: "s1",
  versao: "1.0.0",
  data: "2027-03-15",
  tpDoc: "55",
  CRT: "1",
  itens: [
    {
      numero: 1,
      cAtivSN: "01",
      cClassTrib: "000001",
      ncm: "22030000",
      baseCalculo: "950.00",
      valorImpostoSeletivo: "0.00",
      pIBSSN: "1.25",
      pCBSSN: "2.75",
    },
  ],
};

export const OBS_REGIME_OK = `{"objetos":[{"nObj":1,"estadoItem":"CALCULADO","tribCalc":{"IBSCBS":{"CST":"000","cClassTrib":"000001","gIBSCBS":{"vBC":"1000.00","gIBSUF":{"pIBSUF":"0.10","vIBSUF":"1.00"},"gIBSMun":{"pIBSMun":"0.00","vIBSMun":"0.00"},"vIBS":"1.00","gCBS":{"pCBS":"0.90","vCBS":"56.76"}},"memoriaCalculo":{"cbs":"x","ibsUF":"x","ibsMun":"x"}}}}],"total":{"tribCalc":{"IBSCBSTot":{"vBCIBSCBS":"1000.00","gIBS":{"gIBSUF":{"vDif":"0.00","vDevTrib":"0.00","vIBSUF":"1.00"},"gIBSMun":{"vDif":"0.00","vDevTrib":"0.00","vIBSMun":"0.00"},"vIBS":"1.00","vCredPres":"0.00","vCredPresCondSus":"0.00"},"gCBS":{"vDif":"0.00","vDevTrib":"0.00","vCBS":"56.76","vCredPres":"0.00","vCredPresCondSus":"0.00"}}}}}`;

export const OBS_SIMPLES_OK = `{"oper":{"data":"2027-03-15","tpDoc":"55","CRT":"1"},"objetos":[{"nObj":1,"estadoItem":"CALCULADO","tribCalc":{"vRBSNitem":"950.00","tpRBSN":1,"tpRBSNDescricao":"Receita bruta - interna","vBC":"950.00","pIBSSN":"1.25","vIBSSN":"11.88","vIBSPendSusp":"0.00","pCBSSN":"2.75","vCBSSN":"26.12","vCBSPendSusp":"0.00","IS":{"valor":"0.00"},"totalItem":"38.00","memoriaCalculo":{"cbs":"x","ibs":"x"}}}],"total":{"vRBSNtot":"950.00","vBC":"950.00","vIBSSNtot":"11.88","vIBSSNtotPendSusp":"0.00","vCBSSNtot":"26.12","vCBSSNtotPendSusp":"0.00","totalIs":"0.00","totalTributos":"38.00"}}`;
