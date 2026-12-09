import type { MotorCalculo, Resposta } from "@conforma/dominio/motor";
import type { Caso } from "./corpus.ts";

// Leva um caso do corpus ao método certo da porta, pela rota.
export async function executarCaso(
  motor: MotorCalculo,
  caso: Pick<Caso, "rota" | "corpo">,
): Promise<Resposta<unknown>> {
  const url = new URL(caso.rota, "http://motor");
  const q = (nome: string) => url.searchParams.get(nome) ?? "";
  const corpo = caso.corpo as never;
  switch (url.pathname) {
    case "/observabilidade/regime-geral":
      return motor.calcularRegimeGeral(corpo);
    case "/observabilidade/simples-nacional":
      return motor.calcularSimples(corpo);
    case "/base-calculo/base-calculo-unificada":
      return motor.baseNfe(corpo);
    case "/base-calculo/base-calculo-unificada-nfse":
      return motor.baseNfse(corpo);
    case "/xml/validate":
      return motor.validarXml(
        caso.corpo as string,
        q("tipo") as "nfe" | "nfce" | "nfse",
        q("subtipo") as "nota" | "grupo",
      );
    case "/nfse/indicador-operacao/validate": {
      const c = caso.corpo as Record<string, string>;
      return motor.validarIndicadorNfse({
        cIndOp: c.cIndOp ?? "",
        cClassTrib: c.cClassTrib ?? "",
        nbs: c.nbs ?? "",
        data: c.dataOcorrenciaFatoGerador ?? "",
        ...(c.cTribNac !== undefined ? { cTribNac: c.cTribNac } : {}),
      });
    }
    case "/nfse/local-operacao":
      return motor.localDaOperacaoNfse(q("cIndOp"), q("dataOcorrenciaFatoGerador"));
    case "/nfse/indicador-operacao":
      return motor.indicadoresNfse(q("nbs"), q("dataOcorrenciaFatoGerador"));
    case "/nfse/situacoes-classificacoes-tributarias":
      return motor.classificacoesNfse(q("nbs"), q("data"));
    default:
      throw new Error(`rota sem método na porta: ${url.pathname}`);
  }
}
