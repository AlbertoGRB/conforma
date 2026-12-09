import {
  ROTAS_V1_ENTRADA,
  type EnvioRecebido,
  type PaginaDeEnvio,
} from "@/shared/contratos/v1-entrada";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarPaginaDeEnvio(token: string, sinal?: AbortSignal) {
  return chamarApi<PaginaDeEnvio>(ROTAS_V1_ENTRADA.envioPublico(token), { sinal });
}

export function enviarPeloLink(token: string, tokenTurnstile: string, arquivos: File[]) {
  const formulario = new FormData();
  for (const arquivo of arquivos) formulario.append("arquivos", arquivo);
  // No cabeçalho, para o servidor conferir antes de ler os arquivos.
  return chamarApi<EnvioRecebido>(ROTAS_V1_ENTRADA.envioPublico(token), {
    metodo: "POST",
    formulario,
    cabecalhos: { "x-turnstile": tokenTurnstile },
  });
}
