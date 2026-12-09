import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { paginaDeEnvio, receberEnvioPeloLink } from "@/server/entrada/envio-publico";
import { aceito, ok } from "@/server/respostas";
import { TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK } from "@/shared/contratos/v1-entrada";

// O formato do token é conferido no serviço: token torto responde "link indisponível", como o inexistente.
const parametros = z.strictObject({ token: z.string().max(200) });

// 20 MB de arquivos mais o envelope do multipart.
const LIMITE_DO_CORPO = TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK + 64 * 1024;

export const GET = definirRota(
  { publica: true, limite: "envio_ip", parametros },
  async ({ parametros: p }) => ok(await paginaDeEnvio(p.token)),
);

export const POST = definirRota(
  {
    publica: true,
    limite: "envio_ip",
    multipart: true,
    turnstile: true,
    tamanhoMaximo: LIMITE_DO_CORPO,
    parametros,
  },
  async ({ idRequisicao, formulario, parametros: p }) =>
    aceito(await receberEnvioPeloLink(p.token, formulario!, idRequisicao)),
);
