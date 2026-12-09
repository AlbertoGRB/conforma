import type { DadosCnpj } from "@conforma/dominio/cnpj";

export type DadosDaFonte = Omit<DadosCnpj, "fonte" | "consultadoEm">;
export type RespostaDaFonte = { tipo: "achou"; dados: DadosDaFonte } | { tipo: "nao_achou" };
export type Fonte = {
  nome: string;
  consultar(cnpj: string, sinal: AbortSignal): Promise<RespostaDaFonte>;
};
export type Chamar = (url: string, inicio: RequestInit) => Promise<Response>;

type Cru = Record<string, unknown>;

const texto = (valor: unknown): string | null =>
  typeof valor === "string" && valor.trim() !== "" ? valor.trim() : null;

const simOuNao = (valor: unknown): boolean | null => {
  if (typeof valor === "boolean") return valor;
  if (valor === "S") return true;
  if (valor === "N") return false;
  return null;
};

const codigoIbge = (valor: unknown): string | null => {
  const digitos = String(valor ?? "").replace(/\D/g, "");
  return digitos.length > 0 && digitos.length <= 7 ? digitos.padStart(7, "0") : null;
};

async function buscar(url: string, chamar: Chamar, sinal: AbortSignal): Promise<Cru | "nao_achou"> {
  const resposta = await chamar(url, { headers: { accept: "application/json" }, signal: sinal });
  if (resposta.status === 404) return "nao_achou";
  if (!resposta.ok) throw new Error(`fonte respondeu ${resposta.status}`);
  const corpo: unknown = await resposta.json();
  if (typeof corpo !== "object" || corpo === null) throw new Error("resposta fora do formato");
  return corpo as Cru;
}

function achou(dados: DadosDaFonte): RespostaDaFonte {
  if (!dados.razaoSocial) throw new Error("resposta sem razão social");
  return { tipo: "achou", dados };
}

/** BrasilAPI e Minha Receita devolvem o mesmo desenho. Só os campos de cadastro são lidos: o QSA nem passa por aqui. */
function lerDesenhoDaReceita(cnpj: string, cru: Cru): RespostaDaFonte {
  return achou({
    cnpj,
    razaoSocial: texto(cru.razao_social) ?? "",
    nomeFantasia: texto(cru.nome_fantasia),
    uf: texto(cru.uf),
    municipioIbge: codigoIbge(cru.codigo_municipio_ibge),
    situacaoCadastral: texto(cru.descricao_situacao_cadastral),
    simples: simOuNao(cru.opcao_pelo_simples),
    mei: simOuNao(cru.opcao_pelo_mei),
  });
}

export type Bases = Partial<Record<"brasilapi" | "opencnpj" | "minhareceita", string | undefined>>;

export function fonteBrasilApi(
  chamar: Chamar,
  base = "https://brasilapi.com.br/api/cnpj/v1/",
): Fonte {
  return {
    nome: "brasilapi",
    async consultar(cnpj, sinal) {
      const cru = await buscar(`${base}${cnpj}`, chamar, sinal);
      return cru === "nao_achou" ? { tipo: "nao_achou" } : lerDesenhoDaReceita(cnpj, cru);
    },
  };
}

export function fonteOpenCnpj(chamar: Chamar, base = "https://api.opencnpj.org/"): Fonte {
  return {
    nome: "opencnpj",
    async consultar(cnpj, sinal) {
      const cru = await buscar(`${base}${cnpj}`, chamar, sinal);
      if (cru === "nao_achou") return { tipo: "nao_achou" };
      // O OpenCNPJ só traz o código de município da Receita, que não é o do IBGE: fica sem.
      return achou({
        cnpj,
        razaoSocial: texto(cru.razao_social) ?? "",
        nomeFantasia: texto(cru.nome_fantasia),
        uf: texto(cru.uf),
        municipioIbge: null,
        situacaoCadastral: texto(cru.situacao_cadastral),
        simples: simOuNao(cru.opcao_simples),
        mei: simOuNao(cru.opcao_mei),
      });
    },
  };
}

export function fonteMinhaReceita(chamar: Chamar, base = "https://minhareceita.org/"): Fonte {
  return {
    nome: "minha-receita",
    async consultar(cnpj, sinal) {
      const cru = await buscar(`${base}${cnpj}`, chamar, sinal);
      return cru === "nao_achou" ? { tipo: "nao_achou" } : lerDesenhoDaReceita(cnpj, cru);
    },
  };
}
