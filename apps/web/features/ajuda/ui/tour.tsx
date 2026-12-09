"use client";

import Link from "next/link";
import { useState } from "react";
import { PASSOS_DO_TOUR, VISAO_GERAL } from "@/shared/manual/conteudo";
import { Botao } from "@/shared/ui/botao";
import { Dialogo } from "@/shared/ui/dialogo";

/** O tour de primeiro acesso: poucos passos, cada um com o caminho para a tela que explica. */
export function Tour({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const [indice, setIndice] = useState(0);
  const passo = PASSOS_DO_TOUR[indice]!;
  const ultimo = indice === PASSOS_DO_TOUR.length - 1;

  function fechar() {
    setIndice(0);
    aoFechar();
  }

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={fechar}
      titulo="Tour do Conforma"
      descricao={indice === 0 ? VISAO_GERAL : undefined}
    >
      <section aria-live="polite" className="flex flex-col gap-2">
        <p className="text-sm text-texto-suave tabular-nums">
          Passo {indice + 1} de {PASSOS_DO_TOUR.length}
        </p>
        <h3 className="text-lg font-semibold">{passo.titulo}</h3>
        <p>{passo.texto}</p>
        {passo.href && (
          <p>
            <Link href={passo.href} onClick={fechar} className="font-semibold">
              Ir para esta tela
            </Link>
          </p>
        )}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Botao variante="texto" onClick={fechar}>
          {ultimo ? "Fechar" : "Pular o tour"}
        </Botao>
        <div className="flex gap-2">
          {indice > 0 && (
            <Botao variante="secundario" onClick={() => setIndice(indice - 1)}>
              Voltar
            </Botao>
          )}
          {ultimo ? (
            <Botao onClick={fechar}>Concluir</Botao>
          ) : (
            <Botao onClick={() => setIndice(indice + 1)}>Próximo</Botao>
          )}
        </div>
      </div>
    </Dialogo>
  );
}
