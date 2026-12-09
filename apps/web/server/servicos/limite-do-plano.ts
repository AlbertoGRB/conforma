import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";

const LIMITES = {
  cnpj: {
    campo: "cnpjs",
    mensagem: "Seu plano já está com todos os CNPJs em uso. Suba de plano para cadastrar mais.",
  },
  pessoa: {
    campo: "pessoas",
    mensagem: "Seu plano já está com todas as pessoas em uso. Suba de plano para convidar mais.",
  },
} as const;

/** 422 LIMITE_DO_PLANO quando o plano não comporta mais um CNPJ ativo ou mais uma pessoa. */
export async function exigirQueCabeNoPlano(ctx: Contexto, o: "cnpj" | "pessoa"): Promise<void> {
  const d = await dependencias();
  if (await d.conta.cabeNoPlano(ctx.escritorioId, o)) return;
  throw new ErroDeRota("REGRA_DE_NEGOCIO", LIMITES[o].mensagem, [
    { campo: LIMITES[o].campo, codigo: "LIMITE_DO_PLANO" },
  ]);
}
