"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { ROTULO_PAPEL } from "@/shared/lib/rotulos";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { MenuLateral } from "@/shared/ui/menu-lateral";
// Caminho direto: o índice da análise importa a sessão, e isto fecharia um ciclo.
import { BuscaGlobal } from "@/features/busca";
import { ABRIR_AJUDA, CentralDeAjuda, ConviteDoTour } from "@/features/ajuda";
import { useResumo } from "@/features/analise/hooks/use-analise";
import { useEu } from "../hooks/use-eu";
import { useSair } from "../hooks/use-acesso";

function TelaCheia({ children }: { children: ReactNode }) {
  return <main className="grid min-h-screen place-items-center px-6">{children}</main>;
}

/**
 * Só deixa a tela aparecer com sessão. Sem sessão vai para /entrar; com sessão e sem
 * escritório, para as boas-vindas; com aceite pendente, para o novo aceite (que usa o modo "aceite"). O proxy do servidor protege por baixo; isto cuida da tela.
 */
export function GuardaDeSessao({
  modo,
  children,
}: {
  modo: "area" | "boas-vindas" | "aceite";
  children: ReactNode;
}) {
  const roteador = useRouter();
  const caminho = usePathname();
  const eu = useEu();
  const sair = useSair();
  // A contagem do menu: pendências abertas do mês corrente, sem filtro. Só depois do login.
  const resumo = useResumo({}, { ligado: Boolean(eu.data?.escritorio) });

  const semSessao = eu.error instanceof ErroDeApi && eu.error.codigo === "SEM_SESSAO";
  const destino = semSessao
    ? `/entrar?proximo=${encodeURIComponent(caminho)}`
    : eu.data && modo !== "boas-vindas" && !eu.data.escritorio
      ? "/boas-vindas"
      : eu.data && modo === "boas-vindas" && eu.data.escritorio
        ? "/painel"
        : eu.data && modo === "area" && eu.data.aceitesPendentes.length > 0
          ? `/novo-aceite?proximo=${encodeURIComponent(caminho)}`
          : null;

  useEffect(() => {
    if (destino) roteador.replace(destino);
  }, [destino, roteador]);

  if (eu.isPending || destino) {
    return (
      <TelaCheia>
        <Carregando texto={destino ? "Levando você para o lugar certo…" : "Carregando…"} />
      </TelaCheia>
    );
  }
  if (eu.isError) {
    return (
      <TelaCheia>
        <EstadoErro mensagem={mensagemParaPessoa(eu.error)} aoTentarDeNovo={() => eu.refetch()} />
      </TelaCheia>
    );
  }

  if (modo !== "area") return <>{children}</>;

  const { usuario, escritorio, papel } = eu.data;
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-campo focus:bg-superficie focus:px-4 focus:py-2"
      >
        Pular para o conteúdo
      </a>
      <MenuLateral
        escritorio={escritorio?.nomeFantasia ?? escritorio?.nome ?? ""}
        pessoa={{
          nome: usuario.nome,
          detalhe: papel ? ROTULO_PAPEL[papel] : "",
        }}
        pendenciasAbertas={resumo.data?.geral.abertas ?? null}
        ocultos={papel === "leitura" ? ["relatorios"] : []}
        ativo={
          caminho.startsWith("/configuracoes")
            ? "configuracoes"
            : caminho.startsWith("/importar")
              ? "importar"
              : caminho.startsWith("/pendencias")
                ? "pendencias"
                : caminho.startsWith("/painel")
                  ? "painel"
                  : caminho.startsWith("/resumo")
                    ? "resumo"
                    : caminho.startsWith("/relatorios")
                      ? "relatorios"
                      : caminho.startsWith("/caixa-de-ferramentas")
                        ? "ferramentas"
                        : "clientes"
        }
        saindo={sair.isPending}
        aoAbrirAjuda={() => document.dispatchEvent(new Event(ABRIR_AJUDA))}
        aoSair={() => sair.mutate(undefined, { onSettled: () => roteador.replace("/entrar") })}
      />
      <main
        id="conteudo"
        className="flex min-w-0 flex-1 flex-col gap-5 px-5 py-8 sm:px-10 sm:pb-16"
      >
        <ConviteDoTour usuarioId={usuario.id} />
        {children}
      </main>
      <BuscaGlobal />
      <CentralDeAjuda usuarioId={usuario.id} />
    </div>
  );
}
