import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { MOTIVOS_DE_REGRA_DA_ANALISE } from "@/shared/contratos/v1-analise";
import { mensagemDaRegraDaAnalise } from "./apresentacao";

/** O código do erro decide o texto; só o que a pessoa lê sai daqui. Nunca devolve dado da requisição. */
export function textoDoErroDaAnalise(erro: unknown): string {
  if (erro instanceof ErroDeApi) {
    if (erro.codigo === "REGRA_DE_NEGOCIO") {
      const regra = erro.detalhes.find((d) =>
        (MOTIVOS_DE_REGRA_DA_ANALISE as readonly string[]).includes(d.codigo),
      );
      if (regra) {
        return mensagemDaRegraDaAnalise(
          regra.codigo as (typeof MOTIVOS_DE_REGRA_DA_ANALISE)[number],
        );
      }
    }
    if (erro.codigo === "LIMITE")
      return "Muitas ações seguidas. Espere um instante e tente de novo.";
    if (erro.status === 403) return "O seu acesso não permite esta ação.";
  }
  return mensagemParaPessoa(erro);
}
