import { definirRota } from "@/server/definir-rota";
import { receberEventoDoAsaas } from "@/server/plano/webhook";
import { ok } from "@/server/respostas";
import { CABECALHO_TOKEN_ASAAS } from "@/shared/contratos/v1-plano";

const LIMITE_DO_CORPO = 256 * 1024;

// O corpo não passa por `corpo:` de propósito: o token é conferido antes de qualquer leitura do JSON,
// então quem não tem o token recebe 401 mesmo mandando lixo.
export const POST = definirRota(
  { publica: true, webhook: true, limite: "webhook_asaas", tamanhoMaximo: LIMITE_DO_CORPO },
  async ({ req, corpoBruto }) => {
    await receberEventoDoAsaas({ token: req.headers.get(CABECALHO_TOKEN_ASAAS), corpoBruto });
    return ok({ recebido: true });
  },
);
