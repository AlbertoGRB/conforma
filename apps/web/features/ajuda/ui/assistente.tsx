"use client";

import { useState, type FormEvent } from "react";
import type { RespostaDoAssistente } from "@/shared/contratos/v1-ajuda";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import type { PerguntaPronta } from "@/shared/manual/tipos";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoAreaDeTexto } from "@/shared/ui/campo";
import { textoDaOrigem } from "../model/origem";

export type ItemDaConversa = RespostaDoAssistente & { pergunta: string; titulo: string };

const MAXIMO = 500;

/** A aba Perguntar: a pessoa escreve, o assistente explica, e a resposta diz de onde veio. */
export function Assistente({
  sugestoes,
  conversa,
  enviando,
  erro,
  aoPerguntar,
}: {
  sugestoes: PerguntaPronta[];
  conversa: ItemDaConversa[];
  enviando: boolean;
  erro: unknown;
  aoPerguntar: (pergunta: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const limpo = texto.trim();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (limpo.length < 2 || enviando) return;
    aoPerguntar(limpo);
    setTexto("");
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={enviar} className="flex flex-col gap-3">
        <CampoAreaDeTexto
          rotulo="Sua pergunta sobre esta tela"
          dica="Para explicar, a IA recebe o que esta tela mostra, sem CNPJ, CPF, e-mail e telefone, e com os nomes trocados por códigos. Não escreva dado pessoal na pergunta."
          rows={3}
          maxLength={MAXIMO}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) enviar(e);
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Botao type="submit" carregando={enviando} disabled={limpo.length < 2}>
            {enviando ? "Pensando…" : "Perguntar"}
          </Botao>
          <span className="text-sm text-texto-suave tabular-nums">
            {texto.length} de {MAXIMO}
          </span>
        </div>
      </form>

      {sugestoes.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Sugestões</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {sugestoes.map((s) => (
              <li key={s.pergunta}>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => aoPerguntar(s.pergunta)}
                  className="min-h-11 cursor-pointer rounded-campo border border-borda-campo bg-superficie px-3 text-left text-sm hover:bg-fundo disabled:opacity-60"
                >
                  {s.pergunta}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {erro ? <Aviso tom="erro">{mensagemParaPessoa(erro)}</Aviso> : null}

      <ol
        aria-live="polite"
        aria-label="Respostas"
        className="m-0 flex list-none flex-col gap-3 p-0"
      >
        {conversa.map((item, i) => (
          <li
            key={conversa.length - i}
            className="flex flex-col gap-2 rounded-bloco border border-borda bg-fundo px-4 py-3"
          >
            <p className="text-sm font-semibold">{item.pergunta}</p>
            {item.perguntaPronta && (
              <p className="text-sm text-texto-suave">Resposta para: {item.perguntaPronta}</p>
            )}
            <p className="whitespace-pre-line">{item.resposta}</p>
            <p className="text-xs text-texto-suave">
              {item.titulo}. {textoDaOrigem(item)}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
