import { createHmac } from "node:crypto";

/**
 * HMAC-SHA256 em hex minúsculo do telefone (E.164) ou do e-mail. Serve só para deduplicar. O banco
 * guarda o hash, não o destino, mas um SHA-256 puro de telefone se desfaz por força bruta (o espaço
 * é pequeno); com o segredo, quem lê só a tabela não consegue. O segredo vem da env
 * `DESTINO_HASH_SEGREDO`, lida pelo web e pelo worker; o domínio só o recebe.
 */
export function hashDoDestino(destino: string, segredo: string): string {
  if (!segredo) throw new Error("hashDoDestino precisa do segredo");
  const normalizado = destino.includes("@") ? destino.trim().toLowerCase() : destino.trim();
  return createHmac("sha256", segredo).update(normalizado).digest("hex");
}
