"use client";

import { useState } from "react";
import { Botao } from "@/shared/ui/botao";
import { Dialogo } from "@/shared/ui/dialogo";

export type OpcaoDeMotivo = { valor: string; texto: string };

/**
 * "Por que ignorar?": grupo de rádios com legenda, sem campo de texto. O motivo fica registrado;
 * ignorar não é corrigir.
 */
export function DialogoDeIgnorar({
  aberto,
  aoFechar,
  aoConfirmar,
  opcoes,
  quantasNotas,
  enviando = false,
  erro,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoConfirmar: (motivo: string) => void;
  opcoes: OpcaoDeMotivo[];
  /** Quantas notas serão ignoradas; omitido para um aviso só. */
  quantasNotas?: number | undefined;
  enviando?: boolean;
  erro?: string | null | undefined;
}) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const fechar = () => {
    setMotivo(null);
    aoFechar();
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={fechar}
      titulo="Por que ignorar?"
      descricao={
        <p>
          {quantasNotas !== undefined
            ? `${quantasNotas} ${quantasNotas === 1 ? "nota será ignorada" : "notas serão ignoradas"}. `
            : ""}
          Ignorar não é corrigir, e o motivo fica registrado.
        </p>
      }
    >
      <fieldset className="flex flex-col gap-1 border-0 p-0">
        <legend className="mb-2 font-semibold">Motivo</legend>
        {opcoes.map((o) => (
          <label key={o.valor} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="radio"
              name="motivo-de-ignorar"
              value={o.valor}
              checked={motivo === o.valor}
              onChange={() => setMotivo(o.valor)}
              className="size-5"
            />
            {o.texto}
          </label>
        ))}
      </fieldset>
      {erro && (
        <p role="alert" className="font-semibold text-erro">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Botao variante="secundario" onClick={fechar}>
          Cancelar
        </Botao>
        <Botao
          carregando={enviando}
          disabled={motivo === null}
          onClick={() => motivo && aoConfirmar(motivo)}
        >
          Ignorar
        </Botao>
      </div>
    </Dialogo>
  );
}
