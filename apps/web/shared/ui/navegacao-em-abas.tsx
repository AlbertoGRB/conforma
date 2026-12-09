"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Abas que são páginas de verdade: cada uma tem a sua URL. */
export function NavegacaoEmAbas({
  rotulo,
  itens,
  atual: hrefAtual,
}: {
  rotulo: string;
  itens: { href: string; rotulo: string }[];
  /** Quando a aba vem de ?aba= e não do caminho, quem usa diz qual href está selecionado. */
  atual?: string | undefined;
}) {
  const caminho = usePathname();
  return (
    <nav aria-label={rotulo} className="flex flex-wrap gap-1 border-b border-borda">
      {itens.map((item) => {
        const atual =
          hrefAtual !== undefined
            ? item.href === hrefAtual
            : caminho === item.href || caminho.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={atual ? "page" : undefined}
            className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-4 font-semibold no-underline ${
              atual
                ? "border-primaria text-primaria"
                : "border-transparent text-texto-suave hover:text-texto"
            }`}
          >
            {item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
