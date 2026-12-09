import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type VarianteDoBotao = "primario" | "secundario" | "perigo" | "texto";

const BASE =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-campo px-4 font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-60";

const VARIANTES: Record<VarianteDoBotao, string> = {
  primario: "bg-primaria text-white hover:bg-primaria-forte hover:text-white",
  secundario: "border border-borda-campo bg-superficie text-texto hover:bg-fundo hover:text-texto",
  perigo: "border border-erro bg-superficie text-erro hover:bg-erro-fundo hover:text-erro",
  texto: "bg-transparent text-primaria hover:bg-primaria-clara",
};

export function classeDoBotao(variante: VarianteDoBotao = "primario", extra = "") {
  return `${BASE} ${VARIANTES[variante]} ${extra}`.trim();
}

type PropsDoBotao = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: VarianteDoBotao;
  /** Enquanto envia: desabilita e evita o duplo envio. */
  carregando?: boolean;
};

export function Botao({
  variante = "primario",
  carregando = false,
  type = "button",
  className = "",
  disabled,
  children,
  ...resto
}: PropsDoBotao) {
  return (
    <button
      type={type}
      className={classeDoBotao(variante, className)}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      {...resto}
    >
      {children}
    </button>
  );
}

export function LinkBotao({
  href,
  variante = "primario",
  className = "",
  children,
}: {
  href: string;
  variante?: VarianteDoBotao;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={classeDoBotao(variante, className)}>
      {children}
    </Link>
  );
}
