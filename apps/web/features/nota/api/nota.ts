import { ROTAS_V1_AVISO, type DadosDaNota } from "@/shared/contratos/v1-aviso";
import { ROTAS_V1_ENTRADA, type XmlDaNota } from "@/shared/contratos/v1-entrada";
import { chamarApi } from "@/shared/lib/chamar-api";

/* A análise da nota vem de `features/analise`; aqui ficam as rotas da 006 e da 003. */
export function buscarDadosDaNota(id: string, sinal?: AbortSignal) {
  return chamarApi<DadosDaNota>(ROTAS_V1_AVISO.dadosDaNota(id), { sinal });
}

/** Registra na trilha que o CPF foi mostrado. Dono e analista; 204. */
export function registrarCpfExibido(id: string) {
  return chamarApi(ROTAS_V1_AVISO.cpfExibido(id), { metodo: "POST", corpo: {} });
}

/** URL assinada de 60 s do XML. A rota grava `nota.xml_baixado`; `leitura` recebe 403. */
export function pedirXmlDaNota(id: string) {
  return chamarApi<XmlDaNota>(ROTAS_V1_ENTRADA.xmlDaNota(id));
}
