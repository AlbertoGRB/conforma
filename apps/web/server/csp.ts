const TURNSTILE = "https://challenges.cloudflare.com";

type Opcoes = {
  /** Em desenvolvimento o Next precisa de eval e de websocket para o recarregamento. */
  desenvolvimento: boolean;
  /** Origem do armazenamento do Supabase, de onde vêm as URLs assinadas do logo. */
  origemDoArmazenamento?: string | undefined;
};

/** CSP com nonce, montada a cada requisição pelo proxy. O script só roda com o nonce (e o que ele carrega, por strict-dynamic). */
export function montarCsp(nonce: string, opcoes: Opcoes): string {
  const imagens = ["'self'", "blob:", "data:", opcoes.origemDoArmazenamento].filter(Boolean);
  const diretivas = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${TURNSTILE} 'wasm-unsafe-eval'${opcoes.desenvolvimento ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imagens.join(" ")}`,
    "font-src 'self' data:",
    // O upload do lote vai do navegador direto à URL assinada do Storage.
    `connect-src ${["'self'", opcoes.origemDoArmazenamento].filter(Boolean).join(" ")}${opcoes.desenvolvimento ? " ws: wss:" : ""}`,
    // O DANFSe é um PDF montado no aparelho e mostrado num quadro blob:. O gerador roda num Worker do próprio site.
    `frame-src ${TURNSTILE} blob:`,
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  if (!opcoes.desenvolvimento) diretivas.push("upgrade-insecure-requests");
  return diretivas.join("; ");
}

export function novoNonce(): string {
  return btoa(crypto.randomUUID());
}

const CAMINHOS_PUBLICOS = [
  "/entrar",
  "/criar-conta",
  "/confira-seu-email",
  "/esqueci-senha",
  "/redefinir-senha",
  "/convite",
  "/descadastro",
  "/enviar",
  "/termos",
  "/privacidade",
  "/dpa",
  // 009 · Ferramentas grátis: a página e o gerador do DANFSe (wasm) abrem sem login.
  "/ferramentas",
  "/danfse",
];

/** O que a pessoa abre sem sessão. A api/v1 e o callback cuidam do próprio acesso. */
export function caminhoPublico(caminho: string): boolean {
  if (caminho.startsWith("/api/") || caminho.startsWith("/auth/")) return true;
  return CAMINHOS_PUBLICOS.some((p) => caminho === p || caminho.startsWith(`${p}/`));
}
