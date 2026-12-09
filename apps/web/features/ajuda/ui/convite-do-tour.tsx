"use client";

import { useSyncExternalStore } from "react";
import { PASSOS_DO_TOUR } from "@/shared/manual/conteudo";
import { Botao } from "@/shared/ui/botao";
import { ABRIR_TOUR, assinarTourVisto, marcarTourVisto, tourJaVisto } from "../model/tour";

/**
 * O convite para o tour no primeiro acesso. Fica no alto do conteúdo, sem cobrir a tela, e some
 * de vez quando a pessoa começa, pula ou fecha o tour.
 */
export function ConviteDoTour({ usuarioId }: { usuarioId: string }) {
  const visto = useSyncExternalStore(
    assinarTourVisto,
    () => tourJaVisto(usuarioId),
    () => true,
  );
  if (visto) return null;

  return (
    <section
      aria-label="Primeiro acesso"
      className="flex flex-col gap-3 rounded-bloco border border-primaria-borda bg-primaria-clara px-4 py-3 text-primaria-texto sm:flex-row sm:items-center sm:justify-between"
    >
      <p>
        <span className="font-semibold">Primeira vez no Conforma?</span> Um tour de{" "}
        {PASSOS_DO_TOUR.length} passos mostra por onde começar. A qualquer hora, o botão Ajuda do
        menu explica a tela em que você está.
      </p>
      <div className="flex shrink-0 gap-2">
        <Botao onClick={() => document.dispatchEvent(new Event(ABRIR_TOUR))}>Começar o tour</Botao>
        <Botao variante="texto" onClick={() => marcarTourVisto(usuarioId)}>
          Agora não
        </Botao>
      </div>
    </section>
  );
}
