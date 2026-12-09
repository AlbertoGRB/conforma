"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Avatar, LogoConforma } from "./marca";

export type ItemDoMenu =
  | "painel"
  | "resumo"
  | "clientes"
  | "pendencias"
  | "importar"
  | "relatorios"
  | "ferramentas"
  | "configuracoes";

type Item = { chave: string; rotulo: string; href?: string; icone: ReactNode };

function Icone({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

// Os itens sem `href` são das próximas features (painel, notas, relatórios): aparecem no
// menu do protótipo, mas ainda não levam a lugar nenhum.
const ITENS: Item[] = [
  {
    chave: "painel",
    rotulo: "Painel",
    href: "/painel",
    icone: (
      <Icone>
        <rect x="3" y="3" width="7" height="9" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="16" width="7" height="5" rx="1" />
      </Icone>
    ),
  },
  {
    chave: "resumo",
    rotulo: "Resumo de hoje",
    href: "/resumo",
    icone: (
      <Icone>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </Icone>
    ),
  },
  {
    chave: "clientes",
    rotulo: "Clientes",
    href: "/clientes",
    icone: (
      <Icone>
        <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
        <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
        <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
        <path d="M10 6h4M10 10h4M10 14h4M10 18h4" />
      </Icone>
    ),
  },
  {
    chave: "pendencias",
    rotulo: "Pendências",
    href: "/pendencias",
    icone: (
      <Icone>
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
        <path d="M12 9v4M12 17h.01" />
      </Icone>
    ),
  },
  {
    chave: "importar",
    rotulo: "Importar notas",
    href: "/importar",
    icone: (
      <Icone>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="m17 8-5-5-5 5M12 3v12" />
      </Icone>
    ),
  },
  {
    chave: "relatorios",
    rotulo: "Relatórios",
    href: "/relatorios",
    icone: (
      <Icone>
        <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
        <path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8" />
      </Icone>
    ),
  },
  {
    chave: "ferramentas",
    rotulo: "Ferramentas",
    href: "/caixa-de-ferramentas",
    icone: (
      <Icone>
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </Icone>
    ),
  },
  {
    chave: "configuracoes",
    rotulo: "Configurações",
    href: "/configuracoes/escritorio",
    icone: (
      <Icone>
        <path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4" />
      </Icone>
    ),
  },
];

const CLASSE_ITEM =
  "flex min-h-11 items-center gap-3 rounded-campo px-3 text-menu-texto no-underline";

const ICONE_DA_AJUDA = (
  <Icone>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" />
  </Icone>
);

export function MenuLateral({
  escritorio,
  pessoa,
  ativo,
  pendenciasAbertas,
  ocultos = [],
  aoSair,
  aoAbrirAjuda,
  saindo = false,
}: {
  escritorio: string;
  pessoa: { nome: string; detalhe: string };
  ativo: ItemDoMenu;
  /** `abertas` do resumo sem competência; sem contagem (ou zero), o item fica sem número. */
  pendenciasAbertas?: number | null;
  /** Itens que o papel da pessoa não usa (Relatórios para `leitura`). */
  ocultos?: ItemDoMenu[];
  aoSair: () => void;
  /** O botão Ajuda (spec 019); sem ele o menu não mostra o botão. */
  aoAbrirAjuda?: () => void;
  saindo?: boolean;
}) {
  const [aberto, setAberto] = useState(false);

  return (
    <aside className="flex flex-col bg-menu text-menu-texto lg:sticky lg:top-0 lg:h-screen lg:w-62 lg:shrink-0 lg:overflow-y-auto">
      <div className="flex items-center justify-between px-4 py-3 lg:px-4 lg:pt-6 lg:pb-0">
        <Link href="/painel" aria-label="Conforma, ir para o painel" className="px-2 py-2">
          <LogoConforma />
        </Link>
        <div className="flex items-center gap-2 lg:hidden">
          {aoAbrirAjuda && (
            <button
              type="button"
              onClick={aoAbrirAjuda}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-campo border border-menu-linha px-3 font-semibold text-white"
            >
              {ICONE_DA_AJUDA}
              Ajuda
            </button>
          )}
          <button
            type="button"
            onClick={() => setAberto((v) => !v)}
            aria-expanded={aberto}
            aria-controls="menu-principal"
            className="min-h-11 cursor-pointer rounded-campo border border-menu-linha px-4 font-semibold text-white"
          >
            Menu
          </button>
        </div>
      </div>

      <div
        id="menu-principal"
        className={`${aberto ? "flex" : "hidden"} flex-1 flex-col gap-6 px-4 pt-4 pb-6 lg:flex lg:pt-6`}
      >
        <div className="flex flex-col gap-0.5 rounded-bloco bg-menu-cartao p-3">
          <span className="text-sm font-semibold text-white">{escritorio}</span>
        </div>

        <nav aria-label="Menu principal" className="flex flex-col gap-1">
          {ITENS.filter((item) => !ocultos.includes(item.chave as ItemDoMenu)).map((item) => {
            const atual = item.chave === ativo;
            if (!item.href) {
              return (
                <span
                  key={item.chave}
                  aria-disabled="true"
                  className={`${CLASSE_ITEM} text-menu-texto-fraco`}
                >
                  {item.icone}
                  <span className="flex-1">{item.rotulo}</span>
                  <span className="text-xs">em breve</span>
                </span>
              );
            }
            const contagem =
              item.chave === "pendencias" && pendenciasAbertas ? pendenciasAbertas : 0;
            return (
              <Link
                key={item.chave}
                href={item.href}
                aria-current={atual ? "page" : undefined}
                className={`${CLASSE_ITEM} hover:bg-menu-cartao hover:text-white ${
                  atual ? "bg-menu-ativo font-semibold text-white" : "font-medium"
                }`}
              >
                {item.icone}
                <span className="flex-1">{item.rotulo}</span>
                {contagem > 0 && (
                  <span
                    aria-hidden="true"
                    className="rounded-full bg-menu-ativo px-2 py-0.5 text-xs font-semibold text-white tabular-nums"
                  >
                    {contagem}
                  </span>
                )}
                {contagem > 0 && <span className="sr-only">, {contagem} abertas</span>}
              </Link>
            );
          })}
        </nav>

        {aoAbrirAjuda && (
          <button
            type="button"
            onClick={aoAbrirAjuda}
            className="hidden min-h-11 cursor-pointer items-center gap-3 rounded-campo px-3 font-medium text-menu-texto hover:bg-menu-cartao hover:text-white lg:flex"
          >
            {ICONE_DA_AJUDA}
            <span className="flex-1 text-left">Ajuda</span>
          </button>
        )}

        <div className="mt-auto flex flex-col gap-3 border-t border-menu-linha pt-3">
          <div className="flex items-center gap-2.5 px-2">
            <Avatar nome={pessoa.nome} cor="var(--color-destaque)" claro />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold text-white">{pessoa.nome}</span>
              <span className="truncate text-[13px] text-menu-texto-fraco">{pessoa.detalhe}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={aoSair}
            disabled={saindo}
            className="min-h-11 cursor-pointer rounded-campo px-2 text-left text-sm text-menu-texto hover:bg-menu-cartao hover:text-white disabled:opacity-60"
          >
            {saindo ? "Saindo…" : "Sair"}
          </button>
        </div>
      </div>
    </aside>
  );
}
