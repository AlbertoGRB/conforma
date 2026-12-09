"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ErroDeApi } from "./chamar-api";

const semSessao = (erro: unknown) => erro instanceof ErroDeApi && erro.codigo === "SEM_SESSAO";

const EVENTO_SEM_SESSAO = "conforma:sem-sessao";

function criarClienteDeConsultas() {
  return new QueryClient({
    // O `useEu` trata a falta de sessão sozinho: a guarda e o convite decidem o que mostrar.
    queryCache: new QueryCache({
      onError: (erro, consulta) => {
        if (!consulta.meta?.tratarSemSessao && semSessao(erro))
          window.dispatchEvent(new Event(EVENTO_SEM_SESSAO));
      },
    }),
    mutationCache: new MutationCache({
      onError: (erro) => {
        if (semSessao(erro)) window.dispatchEvent(new Event(EVENTO_SEM_SESSAO));
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Erro de regra ou de sessão não melhora tentando de novo.
        retry: (tentativas, erro) =>
          !(erro instanceof ErroDeApi && erro.status >= 400 && erro.status < 500) && tentativas < 2,
      },
    },
  });
}

export function ProvedorDeConsultas({ children }: { children: ReactNode }) {
  const roteador = useRouter();
  const caminho = usePathname();
  const [cliente] = useState(criarClienteDeConsultas);

  useEffect(() => {
    function aoPerderASessao() {
      if (caminho.startsWith("/entrar")) return;
      // A sessão caiu: o que ficou na memória é de quem estava logado.
      cliente.clear();
      roteador.replace(`/entrar?proximo=${encodeURIComponent(caminho)}`);
    }
    window.addEventListener(EVENTO_SEM_SESSAO, aoPerderASessao);
    return () => window.removeEventListener(EVENTO_SEM_SESSAO, aoPerderASessao);
  }, [cliente, caminho, roteador]);

  return <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
}
