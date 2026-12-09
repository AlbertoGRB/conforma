"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Diálogo modal sobre o `<dialog>` nativo: o navegador prende o foco, deixa o fundo inerte e fecha
 * com Esc. O foco volta a quem abriu. Sem `showModal` (testes em jsdom), cai para o atributo `open`.
 */
export function Dialogo({
  aberto,
  aoFechar,
  titulo,
  descricao,
  children,
  largura = "max-w-lg",
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  descricao?: ReactNode;
  children: ReactNode;
  largura?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const quemAbriu = useRef<HTMLElement | null>(null);
  const id = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) {
      quemAbriu.current = document.activeElement as HTMLElement | null;
      if (typeof dialogo.showModal === "function") dialogo.showModal();
      else dialogo.setAttribute("open", "");
      if (!dialogo.contains(document.activeElement)) dialogo.focus();
    } else if (!aberto && dialogo.open) {
      if (typeof dialogo.close === "function") dialogo.close();
      else dialogo.removeAttribute("open");
      quemAbriu.current?.focus();
    }
  }, [aberto]);

  function aoFecharNativo() {
    quemAbriu.current?.focus();
    if (aberto) aoFechar();
  }

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={`${id}-titulo`}
      aria-describedby={descricao ? `${id}-descricao` : undefined}
      onClose={aoFecharNativo}
      onKeyDown={(e) => {
        // Esc fecha por aqui em todo navegador (e nos testes, onde o evento nativo não existe).
        if (e.key === "Escape") {
          e.preventDefault();
          aoFechar();
        }
      }}
      className={`m-auto w-[calc(100%-2rem)] ${largura} rounded-cartao border border-borda bg-superficie p-0 text-texto shadow-xl backdrop:bg-black/50`}
    >
      {aberto && (
        <div className="flex flex-col gap-4 p-6">
          <h2 id={`${id}-titulo`} className="text-xl font-semibold">
            {titulo}
          </h2>
          {descricao && (
            <div id={`${id}-descricao`} className="text-texto-suave">
              {descricao}
            </div>
          )}
          {children}
        </div>
      )}
    </dialog>
  );
}
