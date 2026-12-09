"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type Aba = { id: string; rotulo: string; conteudo: ReactNode; emBreve?: boolean };

export function Abas({
  rotulo,
  abas,
  abaInicial,
}: {
  rotulo: string;
  abas: Aba[];
  /** Aba aberta na primeira vez (por exemplo, vinda de ?aba=). Id desconhecido cai na primeira. */
  abaInicial?: string | undefined;
}) {
  const base = useId();
  const [atual, setAtual] = useState(
    abaInicial && abas.some((a) => a.id === abaInicial) ? abaInicial : abas[0]!.id,
  );
  const botoes = useRef<Record<string, HTMLButtonElement | null>>({});

  function aoTeclar(evento: KeyboardEvent, indice: number) {
    const passo = evento.key === "ArrowRight" ? 1 : evento.key === "ArrowLeft" ? -1 : 0;
    if (!passo) return;
    evento.preventDefault();
    const proxima = abas[(indice + passo + abas.length) % abas.length]!;
    setAtual(proxima.id);
    botoes.current[proxima.id]?.focus();
  }

  const aba = abas.find((a) => a.id === atual)!;

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label={rotulo}
        className="flex flex-wrap gap-1 border-b border-borda"
      >
        {abas.map((a, i) => {
          const selecionada = a.id === atual;
          return (
            <button
              key={a.id}
              ref={(no) => {
                botoes.current[a.id] = no;
              }}
              type="button"
              role="tab"
              id={`${base}-aba-${a.id}`}
              aria-selected={selecionada}
              aria-controls={`${base}-painel-${a.id}`}
              tabIndex={selecionada ? 0 : -1}
              onClick={() => setAtual(a.id)}
              onKeyDown={(e) => aoTeclar(e, i)}
              className={`-mb-px inline-flex min-h-11 cursor-pointer items-center gap-2 border-b-2 px-4 font-semibold ${
                selecionada
                  ? "border-primaria text-primaria"
                  : "border-transparent text-texto-suave hover:text-texto"
              }`}
            >
              {a.rotulo}
              {a.emBreve && (
                <span className="rounded-full bg-fundo px-2 py-0.5 text-xs font-semibold text-texto-suave">
                  em breve
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${base}-painel-${aba.id}`}
        aria-labelledby={`${base}-aba-${aba.id}`}
        tabIndex={0}
      >
        {aba.conteudo}
      </div>
    </div>
  );
}
