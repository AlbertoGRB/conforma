import type { ReactNode } from "react";

export type Tom = "sucesso" | "erro" | "atencao" | "info" | "neutro";
export type Icone =
  "certo" | "bloqueio" | "alerta" | "olho" | "mao" | "relogio" | "traco" | "simulado";

const TONS: Record<Tom, string> = {
  sucesso: "bg-sucesso-fundo text-sucesso border-sucesso/30",
  erro: "bg-erro-fundo text-erro border-erro/30",
  atencao: "bg-atencao-fundo text-atencao border-atencao/30",
  info: "bg-info-fundo text-info border-info/30",
  neutro: "bg-fundo text-texto-suave border-borda-campo",
};

const CAMINHOS: Record<Icone, ReactNode> = {
  certo: <path d="m5 12 5 5 9-10" />,
  bloqueio: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m6 6 12 12" />
    </>
  ),
  alerta: <path d="M12 4 3 20h18ZM12 10v4M12 17h.01" />,
  olho: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  mao: (
    <path d="M7 12V6a2 2 0 0 1 4 0v5m0-1a2 2 0 0 1 4 0v2m0-1a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-3-5a2 2 0 0 1 3-2l2 2" />
  ),
  relogio: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  traco: <path d="M6 12h12" />,
  simulado: <path d="M4 12h4l2-6 4 12 2-6h4" />,
};

/** Ícone decorativo: o texto do selo já diz tudo, a cor e o desenho só reforçam. */
export function IconeDoSelo({ icone }: { icone: Icone }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {CAMINHOS[icone]}
    </svg>
  );
}

export function SeloComIcone({
  tom,
  icone,
  children,
}: {
  tom: Tom;
  icone: Icone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${TONS[tom]}`}
    >
      <IconeDoSelo icone={icone} />
      {children}
    </span>
  );
}
