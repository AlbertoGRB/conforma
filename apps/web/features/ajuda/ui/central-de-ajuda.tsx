"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { GLOSSARIO, MANUAL } from "@/shared/manual/conteudo";
import { recursoDoCaminho, telaDoCaminho } from "@/shared/manual/telas";
import { Abas } from "@/shared/ui/abas";
import { Botao } from "@/shared/ui/botao";
import { Dialogo } from "@/shared/ui/dialogo";
import { usePerguntar } from "../hooks/use-perguntar";
import { ABRIR_AJUDA, ABRIR_TOUR, marcarTourVisto } from "../model/tour";
import { Assistente, type ItemDaConversa } from "./assistente";
import { Tour } from "./tour";

/** A competência que a tela mostra, quando ela está no endereço (painel, pendências). */
function competenciaDoEndereco(): string | null {
  const valor = new URLSearchParams(window.location.search).get("competencia");
  return valor && /^\d{4}-(0[1-9]|1[0-2])$/.test(valor) ? valor : null;
}

/**
 * A ajuda da área logada (spec 019): o manual da tela aberta, o assistente que explica o que a
 * tela mostra e o tour. Abre pelo botão Ajuda do menu; não tem atalho de tecla.
 */
export function CentralDeAjuda({ usuarioId }: { usuarioId: string }) {
  const caminho = usePathname();
  const tela = telaDoCaminho(caminho) ?? "painel";
  const entrada = MANUAL[tela];
  const [aberta, setAberta] = useState(false);
  const [tourAberto, setTourAberto] = useState(false);
  const [conversa, setConversa] = useState<ItemDaConversa[]>([]);
  const perguntar = usePerguntar();

  useEffect(() => {
    const abrirAjuda = () => setAberta(true);
    const abrirTour = () => {
      setAberta(false);
      setTourAberto(true);
    };
    document.addEventListener(ABRIR_AJUDA, abrirAjuda);
    document.addEventListener(ABRIR_TOUR, abrirTour);
    return () => {
      document.removeEventListener(ABRIR_AJUDA, abrirAjuda);
      document.removeEventListener(ABRIR_TOUR, abrirTour);
    };
  }, []);

  function aoPerguntar(pergunta: string) {
    perguntar.mutate(
      {
        tela,
        recursoId: recursoDoCaminho(caminho),
        competencia: competenciaDoEndereco(),
        pergunta,
      },
      {
        onSuccess: (r) =>
          setConversa((antes) => [{ ...r, pergunta, titulo: entrada.titulo }, ...antes]),
      },
    );
  }

  function fecharTour() {
    setTourAberto(false);
    marcarTourVisto(usuarioId);
  }

  return (
    <>
      <Dialogo
        aberto={aberta}
        aoFechar={() => setAberta(false)}
        titulo={`Ajuda: ${entrada.titulo}`}
        largura="max-w-2xl"
      >
        <Abas
          rotulo="Partes da ajuda"
          abas={[
            {
              id: "tela",
              rotulo: "Esta tela",
              conteudo: (
                <div className="flex flex-col gap-4">
                  <p>{entrada.paraQueServe}</p>
                  <section className="flex flex-col gap-2">
                    <h3 className="font-semibold">Como usar</h3>
                    <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5">
                      {entrada.comoUsar.map((passo) => (
                        <li key={passo}>{passo}</li>
                      ))}
                    </ol>
                  </section>
                  <section className="flex flex-col gap-2">
                    <h3 className="font-semibold">Perguntas frequentes</h3>
                    {entrada.perguntas.map((p) => (
                      <details
                        key={p.pergunta}
                        className="rounded-campo border border-borda px-3 py-2"
                      >
                        <summary className="min-h-8 cursor-pointer font-medium">
                          {p.pergunta}
                        </summary>
                        <p className="pt-2 text-texto-suave">{p.resposta}</p>
                      </details>
                    ))}
                  </section>
                  <div>
                    <Botao
                      variante="secundario"
                      onClick={() => document.dispatchEvent(new Event(ABRIR_TOUR))}
                    >
                      Ver o tour de novo
                    </Botao>
                  </div>
                </div>
              ),
            },
            {
              id: "perguntar",
              rotulo: "Perguntar",
              conteudo: (
                <Assistente
                  sugestoes={entrada.perguntas.slice(0, 3)}
                  conversa={conversa}
                  enviando={perguntar.isPending}
                  erro={perguntar.error}
                  aoPerguntar={aoPerguntar}
                />
              ),
            },
            {
              id: "glossario",
              rotulo: "Glossário",
              conteudo: (
                <dl className="m-0 flex flex-col gap-3">
                  {GLOSSARIO.map((t) => (
                    <div key={t.termo}>
                      <dt className="font-semibold">{t.termo}</dt>
                      <dd className="m-0 text-texto-suave">{t.explicacao}</dd>
                    </div>
                  ))}
                </dl>
              ),
            },
          ]}
        />
      </Dialogo>
      <Tour aberto={tourAberto} aoFechar={fecharTour} />
    </>
  );
}
