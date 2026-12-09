import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { opcoesDoCookie } from "@/adapters/supabase/opcoes-do-cookie";
import { caminhoPublico, montarCsp, novoNonce } from "@/server/csp";

function origemDoArmazenamento(): string | undefined {
  try {
    return process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : undefined;
  } catch {
    return undefined;
  }
}

/** Renova a sessão, aplica a CSP com nonce e manda para /entrar quem abre área logada sem sessão. */
export async function proxy(req: NextRequest) {
  const nonce = novoNonce();
  const csp = montarCsp(nonce, {
    desenvolvimento: process.env.NODE_ENV !== "production",
    origemDoArmazenamento: origemDoArmazenamento(),
  });

  // O Next lê o nonce da CSP que viaja na requisição.
  const cabecalhosDaRequisicao = () => {
    const cabecalhos = new Headers(req.headers);
    cabecalhos.set("x-nonce", nonce);
    cabecalhos.set("content-security-policy", csp);
    return cabecalhos;
  };

  let resposta = NextResponse.next({ request: { headers: cabecalhosDaRequisicao() } });
  const cookiesRenovados: { name: string; value: string; options: Record<string, unknown> }[] = [];

  let logado = false;
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_ANON_KEY;
  if (url && chave) {
    const supabase = createServerClient(url, chave, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (lista) => {
          for (const { name, value, options } of lista) {
            req.cookies.set(name, value);
            cookiesRenovados.push({ name, value, options: { ...options, ...opcoesDoCookie() } });
          }
          resposta = NextResponse.next({ request: { headers: cabecalhosDaRequisicao() } });
          for (const c of cookiesRenovados) resposta.cookies.set(c.name, c.value, c.options);
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    logado = Boolean(data.user);
  }

  if (!logado && !caminhoPublico(req.nextUrl.pathname)) {
    const destino = new URL("/entrar", process.env.URL_PUBLICA ?? req.url);
    const redirecionamento = NextResponse.redirect(destino);
    for (const c of cookiesRenovados) redirecionamento.cookies.set(c.name, c.value, c.options);
    redirecionamento.headers.set("content-security-policy", csp);
    return redirecionamento;
  }

  resposta.headers.set("content-security-policy", csp);
  return resposta;
}

export const config = {
  matcher: [
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
