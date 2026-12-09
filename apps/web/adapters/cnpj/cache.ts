import type { DadosCnpj } from "@conforma/dominio/cnpj";
import type { ConsultaCnpjDetalhada, ResultadoDaConsulta } from "./cadeia";

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

export interface CacheCnpj {
  ler(cnpj: string): Promise<{ dados: DadosCnpj; consultadoEm: Date } | null>;
  gravar(cnpj: string, dados: DadosCnpj, agora: Date): Promise<void>;
}

/** Cache de 7 dias na frente da cadeia. Cache fora do ar nunca derruba a consulta. */
export function comCache(
  base: ConsultaCnpjDetalhada,
  cache: CacheCnpj,
  agora: () => Date,
): ConsultaCnpjDetalhada {
  async function consultarDetalhado(cnpj: string): Promise<ResultadoDaConsulta> {
    try {
      const guardado = await cache.ler(cnpj);
      if (guardado && agora().getTime() - guardado.consultadoEm.getTime() < SETE_DIAS_MS) {
        return { situacao: "achou", dados: guardado.dados };
      }
    } catch {
      // segue para a consulta de verdade
    }
    const resultado = await base.consultarDetalhado(cnpj);
    if (resultado.situacao === "achou") {
      try {
        await cache.gravar(cnpj, resultado.dados, agora());
      } catch {
        // sem cache a consulta continua valendo
      }
    }
    return resultado;
  }

  return {
    consultarDetalhado,
    async consultar(cnpj) {
      const resultado = await consultarDetalhado(cnpj);
      return resultado.situacao === "achou" ? resultado.dados : null;
    },
  };
}
