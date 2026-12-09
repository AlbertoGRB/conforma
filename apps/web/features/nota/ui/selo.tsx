import type { HTMLAttributes } from "react";
import type { TomDoSelo } from "../model/rotulos";

const TONS: Record<TomDoSelo, string> = {
  sucesso: "border-sucesso/40 bg-sucesso-fundo text-sucesso",
  erro: "border-erro/40 bg-erro-fundo text-erro",
  atencao: "border-atencao/40 bg-atencao-fundo text-atencao",
  info: "border-info/40 bg-info-fundo text-info",
  neutro: "border-borda-campo bg-fundo text-texto-suave",
};

/** Etiqueta com texto. A cor reforça, nunca é a única pista: o sentido está sempre escrito. */
export function Selo({
  tom,
  className = "",
  ...resto
}: { tom: TomDoSelo } & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-full border px-3 text-sm font-semibold ${TONS[tom]} ${className}`}
      {...resto}
    />
  );
}
