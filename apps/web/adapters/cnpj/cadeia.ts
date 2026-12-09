import type { ConsultaCnpj, DadosCnpj } from "@conforma/dominio/cnpj";
import {
  fonteBrasilApi,
  fonteMinhaReceita,
  fonteOpenCnpj,
  type Bases,
  type Chamar,
  type Fonte,
} from "./fontes";

export type ResultadoDaConsulta =
  | { situacao: "achou"; dados: DadosCnpj }
  | { situacao: "nao_achou" }
  | { situacao: "indisponivel" };

export interface ConsultaCnpjDetalhada extends ConsultaCnpj {
  consultarDetalhado(cnpj: string): Promise<ResultadoDaConsulta>;
}

/** BrasilAPI, depois OpenCNPJ, depois Minha Receita. */
export const fontesPadrao = (chamar: Chamar, bases: Bases = {}): Fonte[] => [
  fonteBrasilApi(chamar, bases.brasilapi),
  fonteOpenCnpj(chamar, bases.opencnpj),
  fonteMinhaReceita(chamar, bases.minhareceita),
];

function comTempoMaximo<T>(ms: number, rodar: (sinal: AbortSignal) => Promise<T>): Promise<T> {
  const controle = new AbortController();
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const estouro = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => {
      controle.abort();
      rejeitar(new Error("tempo esgotado"));
    }, ms);
  });
  return Promise.race([rodar(controle.signal), estouro]).finally(() => clearTimeout(relogio));
}

export function criarConsultaCnpj(opcoes: {
  fontes: Fonte[];
  tempoMaximoMs: number;
  agora: () => Date;
}): ConsultaCnpjDetalhada {
  async function consultarDetalhado(cnpj: string): Promise<ResultadoDaConsulta> {
    let algumaDisseNaoExiste = false;
    for (const fonte of opcoes.fontes) {
      try {
        const resposta = await comTempoMaximo(opcoes.tempoMaximoMs, (sinal) =>
          fonte.consultar(cnpj, sinal),
        );
        if (resposta.tipo === "achou") {
          return {
            situacao: "achou",
            dados: {
              ...resposta.dados,
              fonte: fonte.nome,
              consultadoEm: opcoes.agora().toISOString(),
            },
          };
        }
        // Uma fonte pode não conhecer o CNPJ alfanumérico ainda; a próxima tenta.
        algumaDisseNaoExiste = true;
      } catch {
        // 5xx, limite, rede ou tempo esgotado: segue para a próxima fonte
      }
    }
    return algumaDisseNaoExiste ? { situacao: "nao_achou" } : { situacao: "indisponivel" };
  }

  return {
    consultarDetalhado,
    async consultar(cnpj) {
      const resultado = await consultarDetalhado(cnpj);
      return resultado.situacao === "achou" ? resultado.dados : null;
    },
  };
}
