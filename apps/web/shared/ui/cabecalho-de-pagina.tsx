import type { ReactNode } from "react";

export function CabecalhoDePagina({
  titulo,
  descricao,
  acoes,
}: {
  titulo: string;
  descricao?: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-[30px] leading-tight font-semibold">{titulo}</h1>
        {descricao && <div className="text-texto-suave">{descricao}</div>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2.5">{acoes}</div>}
    </div>
  );
}

/** Bloco branco com borda, o "cartão" das telas. Nada de cartão dentro de cartão. */
export function Bloco({ children, className = "", ...resto }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={`rounded-cartao border border-borda bg-superficie p-5 sm:p-6 ${className}`}
      {...resto}
    >
      {children}
    </section>
  );
}
