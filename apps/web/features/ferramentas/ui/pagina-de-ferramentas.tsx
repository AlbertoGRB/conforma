import Link from "next/link";
import { LinkBotao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { LogoConforma } from "@/shared/ui/marca";
import { ConsultaDeClassificacao } from "./consulta-de-classificacao";
import { DanfseNoNavegador } from "./danfse-no-navegador";

/** Página pública: o DANFSe no navegador, a consulta de classificação e o convite para o teste grátis. */
export function PaginaDeFerramentas() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-campo focus:bg-superficie focus:px-4 focus:py-2"
      >
        Pular para o conteúdo
      </a>
      <header className="border-b border-borda bg-superficie">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Link href="/ferramentas" aria-label="Conforma, ferramentas grátis">
            <LogoConforma escuro={false} />
          </Link>
          <nav aria-label="Acesso" className="flex flex-wrap items-center gap-2">
            <LinkBotao href="/painel" variante="texto">
              Entrar no Conforma
            </LinkBotao>
            <LinkBotao href="/criar-conta" variante="secundario">
              Teste grátis
            </LinkBotao>
          </nav>
        </div>
      </header>

      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-5 py-8 sm:px-8 sm:pb-16"
      >
        <div className="flex flex-col gap-1">
          <h1 className="text-[30px] leading-tight font-semibold">Ferramentas grátis</h1>
          <p className="text-texto-suave">
            Para o dia a dia de quem trabalha com nota fiscal. Sem cadastro e sem login.
          </p>
        </div>

        <DanfseNoNavegador />
        <ConsultaDeClassificacao />

        <Bloco
          aria-labelledby="titulo-convite"
          className="flex flex-col gap-3 border-primaria-borda bg-primaria-clara"
        >
          <h2 id="titulo-convite" className="text-xl font-semibold text-primaria-texto">
            Confira todas as notas da carteira: teste grátis
          </h2>
          <p className="text-primaria-texto">
            O Conforma confere a CBS e o IBS de cada nota dos seus clientes com a calculadora
            oficial da Receita e mostra o que corrigir primeiro.
          </p>
          <div>
            <LinkBotao href="/criar-conta">Começar o teste grátis</LinkBotao>
          </div>
        </Bloco>
      </main>

      <footer className="border-t border-borda bg-superficie">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-5 py-6 text-[13px] text-texto-fraco sm:px-8">
          <p>
            O Conforma usa o código aberto da Calculadora de Tributos do Consumo e o gerador de
            DANFSe publicados pela Receita Federal. Não é um serviço do governo.
          </p>
          <p>
            <Link href="/termos">Termos de uso</Link> · <Link href="/privacidade">Privacidade</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
