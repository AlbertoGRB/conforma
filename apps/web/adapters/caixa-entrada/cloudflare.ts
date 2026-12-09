import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import PostalMime from "postal-mime";
import { CABECALHO_ASSINATURA_EMAIL, CABECALHO_CARIMBO_EMAIL } from "@/shared/contratos/v1-entrada";
import {
  CABECALHO_DESTINATARIO_EMAIL,
  ErroPermanenteDoEmail,
  type CaixaDeEntrada,
  type EmailRecebido,
} from "./porta";

const TOLERANCIA_EM_SEGUNDOS = 5 * 60;

/** `fulano@empresa.com.br` vira `f***@empresa.com.br`: o domínio ajuda o suporte, o nome fica de fora. */
export function mascararRemetente(endereco: string | undefined): string {
  const [local, dominio] = (endereco ?? "").trim().split("@");
  if (!local || !dominio) return "***";
  return `${local[0]}***@${dominio.toLowerCase()}`;
}

/** O que o Email Worker assina: carimbo, destinatário do envelope e os bytes exatos do e-mail. */
export function assinarEmail(
  segredo: string,
  carimbo: string,
  para: string,
  corpo: Uint8Array,
): string {
  return createHmac("sha256", segredo).update(`${carimbo}.${para}.`).update(corpo).digest("hex");
}

function assinaturaConfere(recebida: string, esperada: string): boolean {
  const casou = /^sha256=([0-9a-f]{64})$/.exec(recebida);
  if (!casou) return false;
  // Mesmo tamanho dos dois lados, então o tempo da comparação não conta nada sobre o conteúdo.
  return timingSafeEqual(Buffer.from(casou[1]!, "hex"), Buffer.from(esperada, "hex"));
}

const sufixo = (nome: string) => /\.(xml|zip)$/i.exec(nome)?.[1]?.toLowerCase();

type Opcoes = {
  /** Lido só na hora de usar, para importar a rota não pedir o segredo. */
  segredo: () => string;
  agora: () => Date;
};

/** Cloudflare Email Routing: um Email Worker repassa o e-mail cru, assinado com HMAC-SHA256. */
export function criarCaixaCloudflare({ segredo, agora }: Opcoes): CaixaDeEntrada {
  return {
    async validar(req) {
      const assinatura = req.headers.get(CABECALHO_ASSINATURA_EMAIL);
      const carimbo = req.headers.get(CABECALHO_CARIMBO_EMAIL);
      const para = req.headers.get(CABECALHO_DESTINATARIO_EMAIL)?.trim().toLowerCase();
      if (!assinatura || !carimbo || !para || !/^[0-9]{1,12}$/.test(carimbo)) return null;

      const segundos = Math.floor(agora().getTime() / 1000);
      if (Math.abs(segundos - Number(carimbo)) > TOLERANCIA_EM_SEGUNDOS) return null;

      const corpo = new Uint8Array(await req.arrayBuffer());
      const esperada = assinarEmail(segredo(), carimbo, para, corpo);
      if (!assinaturaConfere(assinatura, esperada)) return null;

      let aberto;
      try {
        aberto = await PostalMime.parse(corpo, {
          maxNestingDepth: 20,
          maxPartCount: 200,
          maxHeadersSize: 256 * 1024,
          maxRfc822NestingDepth: 2,
        });
      } catch {
        throw new ErroPermanenteDoEmail("mime_ilegivel");
      }

      const anexos: EmailRecebido["anexos"] = [];
      for (const anexo of aberto.attachments) {
        const nome = anexo.filename?.trim() ?? "";
        const tipo = sufixo(nome);
        if (!tipo || typeof anexo.content === "string") continue;
        anexos.push({
          nome,
          tipo: tipo === "zip" ? "application/zip" : "application/xml",
          conteudo: new Uint8Array(anexo.content),
        });
      }

      const idDoCabecalho = aberto.messageId?.replace(/^<|>$/g, "").trim();
      return {
        // Sem Message-ID a idempotência cai para o conteúdo: o mesmo e-mail repetido tem o mesmo hash.
        idMensagem: idDoCabecalho || `sem-id:${createHash("sha256").update(corpo).digest("hex")}`,
        para,
        remetenteMascarado: mascararRemetente(aberto.from?.address),
        anexos,
      };
    },
  };
}
