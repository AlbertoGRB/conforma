import type { ReactNode } from "react";
import { LogoConforma } from "./marca";

const PROMESSAS = [
  "O mesmo cálculo da Receita, com a versão do motor sempre à vista.",
  "Relatório mensal com a marca do seu escritório, pronto para o cliente.",
  "XML apagado em 90 dias e CPF de pessoa física mascarado.",
];

/** Duas colunas das telas de acesso: promessa à esquerda, formulário à direita. */
export function MolduraDeAcesso({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-wrap bg-fundo">
      <section className="flex min-w-0 flex-[1_1_480px] flex-col gap-10 bg-menu px-8 py-10 text-menu-texto lg:px-14 lg:py-12">
        <LogoConforma tamanho={32} />
        <div className="mt-auto flex max-w-lg flex-col gap-4">
          <p className="text-4xl leading-tight font-semibold tracking-tight text-white">
            As notas dos seus clientes conferidas antes de a Sefaz recusar.
          </p>
          <p className="text-[17px]">
            O Conforma confere a CBS e o IBS de cada nota com a calculadora oficial da Receita.
            Depois mostra ao escritório o que corrigir primeiro.
          </p>
        </div>
        <ul className="mb-auto flex max-w-lg flex-col gap-3.5">
          {PROMESSAS.map((texto) => (
            <li key={texto} className="flex items-start gap-3">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--color-destaque)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="mt-0.5 shrink-0"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
              <span>{texto}</span>
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-menu-texto-fraco">
          O Conforma usa o código aberto da Calculadora de Tributos do Consumo, publicado pela
          Receita Federal. Não é um serviço do governo.
        </p>
      </section>

      <main className="flex min-w-0 flex-[1_1_420px] items-center justify-center px-8 py-12">
        <div className="flex w-full max-w-100 flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-[26px] leading-tight font-semibold">{titulo}</h1>
            {subtitulo && <p className="text-texto-suave">{subtitulo}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
