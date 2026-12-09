import type { NextConfig } from "next";

// A CSP com nonce (script-src e frame-src liberando o Turnstile) é montada a cada requisição
// no proxy.ts, porque o nonce muda sempre. Aqui ficam só as diretivas que não dependem dele.
const CSP_FIXA = "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";

const cabecalhosDeSeguranca = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Content-Security-Policy", value: CSP_FIXA },
];

// O token do link de envio vai no caminho: sem estes dois cabeçalhos HTTP ele pode vazar pelo
// Referer e ficar em cache. A meta tag da página não basta (o cabeçalho vale antes do HTML).
const cabecalhosDoEnvioPublico = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "no-store" },
];

// O gerador de DANFSe tem 7,3 MiB em gzip e leva o SHA-256 no nome: o conteúdo nunca muda sob o
// mesmo nome, então o navegador guarda por um ano. O manifesto.json fica fora (a tela o pede sem cache).
const ARQUIVOS_DO_DANFSE =
  "/danfse/:arquivo(danfse\\.[0-9a-f]{64}\\.wasm|wasm_exec\\.[0-9a-f]{8}\\.js)";
const cabecalhosDoDanfse = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const nextConfig: NextConfig = {
  transpilePackages: ["@conforma/dominio", "@conforma/ia"],
  poweredByHeader: false,
  async headers() {
    // A regra de `/enviar` vem depois: no mesmo cabeçalho, a última vence.
    return [
      { source: "/:path*", headers: cabecalhosDeSeguranca },
      { source: "/enviar/:path*", headers: cabecalhosDoEnvioPublico },
      { source: ARQUIVOS_DO_DANFSE, headers: cabecalhosDoDanfse },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
