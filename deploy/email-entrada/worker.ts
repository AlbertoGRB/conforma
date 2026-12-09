/**
 * Email Worker da entrada de notas (spec 003). Recebe o e-mail do Cloudflare Email Routing, assina os
 * bytes exatos com HMAC-SHA256 e entrega ao webhook do Conforma. Não lê, não guarda e não registra o
 * conteúdo do e-mail: quem abre o MIME e escolhe os anexos é o servidor.
 *
 * A assinatura cobre `<carimbo>.<destinatário>.<corpo>`, a mesma conta de
 * `apps/web/adapters/caixa-entrada/cloudflare.ts`.
 */

type Mensagem = {
  /** Destinatário do envelope, o endereço que de fato recebeu o e-mail. */
  readonly to: string;
  readonly raw: ReadableStream<Uint8Array>;
  readonly rawSize: number;
  setReject(motivo: string): void;
};

type Ambiente = {
  /** Endereço completo do webhook, por exemplo https://app.exemplo.com.br/api/v1/webhooks/email */
  WEBHOOK_URL: string;
  /** Segredo compartilhado; entra por `wrangler secret put`, nunca no wrangler.toml. */
  SEGREDO_EMAIL: string;
};

const LIMITE_EM_BYTES = 25 * 1024 * 1024;
const encoder = new TextEncoder();

function paraHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function assinar(
  segredo: string,
  carimbo: string,
  para: string,
  corpo: Uint8Array,
): Promise<string> {
  const prefixo = encoder.encode(`${carimbo}.${para}.`);
  const mensagem = new Uint8Array(prefixo.byteLength + corpo.byteLength);
  mensagem.set(prefixo, 0);
  mensagem.set(corpo, prefixo.byteLength);
  const chave = await crypto.subtle.importKey(
    "raw",
    encoder.encode(segredo),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return paraHex(await crypto.subtle.sign("HMAC", chave, mensagem));
}

export default {
  async email(mensagem: Mensagem, ambiente: Ambiente): Promise<void> {
    if (mensagem.rawSize > LIMITE_EM_BYTES) {
      mensagem.setReject("Mensagem maior que 25 MB.");
      return;
    }

    const corpo = new Uint8Array(await new Response(mensagem.raw).arrayBuffer());
    const para = mensagem.to.trim().toLowerCase();
    const carimbo = String(Math.floor(Date.now() / 1000));
    const assinatura = await assinar(ambiente.SEGREDO_EMAIL, carimbo, para, corpo);

    const resposta = await fetch(ambiente.WEBHOOK_URL, {
      method: "POST",
      headers: {
        "content-type": "message/rfc822",
        "x-conforma-assinatura": `sha256=${assinatura}`,
        "x-conforma-carimbo": carimbo,
        "x-conforma-para": para,
      },
      body: corpo,
    });

    // O servidor responde 2xx para tudo que não tem como dar certo (endereço inexistente, sem anexo,
    // repetido). Só falha do servidor ou do limite derruba a entrega, para o remetente receber o aviso.
    if (resposta.status >= 500 || resposta.status === 429) {
      throw new Error(`webhook respondeu ${resposta.status}`);
    }
  },
};
