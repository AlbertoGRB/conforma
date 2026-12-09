const ENDERECO = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TEMPO_MAXIMO_MS = 5000;
const TENTATIVAS = 2;
const PAUSA_ENTRE_TENTATIVAS_MS = 300;

type Opcoes = {
  segredo?: string;
  fetch?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
};

const esperarDeVerdade = (ms: number) => new Promise<void>((pronto) => setTimeout(pronto, ms));

/**
 * A conferência é no servidor, com o segredo em variável de ambiente. Qualquer dúvida recusa.
 * Rede fora, tempo esgotado ou erro da Cloudflare (429, 5xx) têm uma segunda tentativa, com a
 * mesma chave de idempotência: o token só vale uma vez, e a chave deixa a Cloudflare conferir
 * de novo o mesmo pedido. Resposta "não é uma pessoa" não se repete.
 */
export async function verificarTurnstile(
  token: string,
  ip: string,
  opcoes: Opcoes = {},
): Promise<boolean> {
  const segredo = opcoes.segredo ?? process.env.TURNSTILE_SECRET_KEY ?? "";
  if (!token || !segredo) return false;
  const chamar = opcoes.fetch ?? fetch;
  const esperar = opcoes.esperar ?? esperarDeVerdade;
  const formulario = new URLSearchParams({
    secret: segredo,
    response: token,
    idempotency_key: crypto.randomUUID(),
  });
  if (ip && ip !== "desconhecido") formulario.set("remoteip", ip);

  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    if (tentativa > 1) await esperar(PAUSA_ENTRE_TENTATIVAS_MS);
    try {
      const resposta = await chamar(ENDERECO, {
        method: "POST",
        body: formulario,
        signal: AbortSignal.timeout(TEMPO_MAXIMO_MS),
      });
      if (!resposta.ok) continue;
      const corpo = (await resposta.json()) as { success?: boolean };
      return corpo.success === true;
    } catch {
      // rede fora ou tempo esgotado: vale a próxima tentativa
    }
  }
  return false;
}
