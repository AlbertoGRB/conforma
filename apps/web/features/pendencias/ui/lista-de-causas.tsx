"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Causa } from "@/shared/contratos/v1-analise";
import { formatarData } from "@/shared/lib/formatacao";
import {
  formatarReais,
  LinkDePonte,
  podeIgnorar,
  PONTES,
  RAZAO_DA_CONTA_SOMENTE_LEITURA,
  SeloDeSeveridade,
  SeloSimulado,
  TEXTO_DE_LEITURA,
  textoDaCausa,
  textoDoErroDaAnalise,
  useAcessoDeEscrita,
  useCorrigirCausa,
  useIgnorarCausa,
  useReabrirCausa,
} from "@/features/analise";
import { useEu } from "@/features/sessao";
import { Botao } from "@/shared/ui/botao";
import { ROTULO_DO_MOTIVO_DE_IGNORAR } from "../model/filtros";
import { DialogoDeIgnorar } from "./dialogo-de-ignorar";
import { NotasDaCausa } from "./notas-da-causa";

const OPCOES = Object.entries(ROTULO_DO_MOTIVO_DE_IGNORAR).map(([valor, texto]) => ({
  valor,
  texto,
}));
const CAMPOS = ["INPUT", "TEXTAREA", "SELECT"];

function ehCampo(alvo: EventTarget | null): boolean {
  const el = alvo as HTMLElement | null;
  return !!el && (CAMPOS.includes(el.tagName) || el.isContentEditable);
}

type Aviso = { texto: string; causaId: string | null };

/**
 * A fila de causas. As letras (R, I, A, setas, Enter) só valem com o foco dentro da lista e nunca
 * em campo; tudo o que elas fazem também é um botão com nome.
 */
export function ListaDeCausas({
  causas,
  rotulo,
  modo,
  mostrarAjuda = true,
  vazio = null,
}: {
  causas: Causa[];
  rotulo: string;
  /** "aberta" mostra resolver e ignorar; as outras mostram reabrir. */
  modo: "aberta" | "corrigida" | "ignorada";
  mostrarAjuda?: boolean;
  /** O que aparece sem nenhuma causa. A lista continua montada para o aviso com Desfazer não sumir. */
  vazio?: ReactNode;
}) {
  const eu = useEu();
  const acesso = useAcessoDeEscrita();
  const corrigir = useCorrigirCausa();
  const ignorar = useIgnorarCausa();
  const reabrir = useReabrirCausa();
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ignorando, setIgnorando] = useState<Causa | null>(null);
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});
  const [ajudaEscondida, setAjudaEscondida] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const focoPendente = useRef<string | null | undefined>(undefined);

  // Quando a causa sai da lista, o foco vai para a próxima (ou para o título).
  useEffect(() => {
    if (focoPendente.current === undefined) return;
    const id = focoPendente.current;
    focoPendente.current = undefined;
    const alvo = id ? document.querySelector<HTMLElement>(`[data-causa-id="${id}"]`) : null;
    (alvo ?? titulo.current)?.focus();
  }, [causas]);

  const desabilitado = acesso.contaSuspensa;

  function proximaDe(id: string): string | null {
    const i = causas.findIndex((c) => c.id === id);
    return causas[i + 1]?.id ?? causas[i - 1]?.id ?? null;
  }

  function resolver(c: Causa) {
    if (!acesso.podeEscrever || desabilitado) return;
    setErro(null);
    focoPendente.current = proximaDe(c.id);
    corrigir.mutate(
      { id: c.id },
      {
        onSuccess: () =>
          setAviso({
            causaId: c.id,
            texto: `${c.notasAbertas} ${c.notasAbertas === 1 ? "nota" : "notas"} de ${c.clienteNome} marcadas como resolvidas. O Conforma confere de novo quando chegarem as próximas notas.`,
          }),
        onError: (e) => {
          focoPendente.current = undefined;
          setErro(textoDoErroDaAnalise(e));
        },
      },
    );
  }

  function desfazer(causaId: string) {
    reabrir.mutate(
      { id: causaId },
      {
        onSuccess: () => setAviso(null),
        onError: (e) => setErro(textoDoErroDaAnalise(e)),
      },
    );
  }

  function reabrirAgora(c: Causa) {
    if (!acesso.podeEscrever || desabilitado) return;
    setErro(null);
    focoPendente.current = proximaDe(c.id);
    reabrir.mutate({ id: c.id }, { onError: (e) => setErro(textoDoErroDaAnalise(e)) });
  }

  function ignorarComMotivo(c: Causa, motivo: string) {
    focoPendente.current = proximaDe(c.id);
    ignorar.mutate(
      { id: c.id, motivo: motivo as keyof typeof ROTULO_DO_MOTIVO_DE_IGNORAR },
      {
        onSuccess: () => {
          setIgnorando(null);
          setAviso({
            causaId: null,
            texto: `${c.notasAbertas} ${c.notasAbertas === 1 ? "nota ignorada" : "notas ignoradas"} de ${c.clienteNome}. O motivo ficou registrado.`,
          });
        },
        onError: () => {
          focoPendente.current = undefined;
        },
      },
    );
  }

  function aoTeclar(e: KeyboardEvent<HTMLUListElement>) {
    if (ehCampo(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-causa-id]");
    if (!item) return;
    const id = item.dataset.causaId!;
    const causa = causas.find((c) => c.id === id);
    if (!causa) return;
    const itens = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-causa-id]"));
    const i = itens.indexOf(item);
    const noItem = e.target === item;

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      itens[i + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
    } else if (e.key === "Enter" && noItem) {
      e.preventDefault();
      setAbertas((a) => ({ ...a, [id]: !a[id] }));
    } else if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      if (modo === "aberta") resolver(causa);
      else reabrirAgora(causa);
    } else if (e.key.toLowerCase() === "i" && modo === "aberta") {
      if (acesso.podeEscrever && !desabilitado && podeIgnorar(eu.data?.papel, causa.severidade)) {
        e.preventDefault();
        setIgnorando(causa);
      }
    } else if (
      e.key.toLowerCase() === "a" &&
      causa.severidade !== "revisar" &&
      PONTES.avisarCliente.ativa
    ) {
      e.preventDefault();
      window.location.assign(PONTES.avisarCliente.caminho(causa.clienteId, causa.id));
    }
  }

  // Sem causa e sem aviso, só o estado vazio. Logo depois de resolver a última causa o aviso fica,
  // com o Desfazer, e o estado vazio aparece embaixo dele.
  if (causas.length === 0 && !aviso && !erro) return <>{vazio}</>;

  return (
    <div className="flex flex-col gap-3">
      <h2 ref={titulo} tabIndex={-1} className="text-lg font-semibold">
        {rotulo}
      </h2>

      {acesso.somenteLeitura && <p className="text-texto-suave">{TEXTO_DE_LEITURA}</p>}
      {acesso.contaSuspensa && <p className="text-texto-suave">{RAZAO_DA_CONTA_SOMENTE_LEITURA}</p>}

      {mostrarAjuda && causas.length > 0 && acesso.podeEscrever && !ajudaEscondida && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-texto-suave">
          Com o foco numa causa: setas para mover, Enter para ver as notas, R para resolver, I para
          ignorar. Aperte ? para ver todos os atalhos.
          <Botao variante="texto" onClick={() => setAjudaEscondida(true)}>
            Esconder a ajuda
          </Botao>
        </p>
      )}

      <div role="status" className="flex flex-col gap-1">
        {aviso && (
          <div className="flex flex-wrap items-center gap-3 rounded-bloco border border-sucesso/40 bg-sucesso-fundo px-4 py-3 text-sucesso">
            <span>{aviso.texto}</span>
            {aviso.causaId && (
              <Botao variante="secundario" onClick={() => desfazer(aviso.causaId!)}>
                Desfazer
              </Botao>
            )}
            <Botao variante="texto" onClick={() => setAviso(null)}>
              Fechar
            </Botao>
          </div>
        )}
      </div>
      {erro && (
        <p role="alert" className="font-semibold text-erro">
          {erro}
        </p>
      )}
      {causas.length === 0 && vazio}

      <ul
        aria-label={rotulo}
        onKeyDown={aoTeclar}
        className="m-0 flex list-none flex-col gap-3 p-0"
      >
        {causas.map((c) => (
          <li
            key={c.id}
            data-causa-id={c.id}
            tabIndex={0}
            className="flex flex-col gap-3 rounded-cartao border border-borda bg-superficie p-5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <SeloDeSeveridade severidade={c.severidade} />
              {c.simulado && <SeloSimulado />}
              <h3 className="text-base font-semibold">{c.exemplo.titulo}</h3>
            </div>
            <p className="text-sm">
              <Link href={`/clientes/${c.clienteId}`}>{c.clienteNome}</Link> ·{" "}
              {textoDaCausa(c.severidade, c.notasAbertas)}
            </p>
            <dl className="grid gap-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="font-semibold">O que está errado</dt>
                <dd>{c.exemplo.oQueEstaErrado}</dd>
              </div>
              <div>
                <dt className="font-semibold">O que isso causa</dt>
                <dd>{c.exemplo.impacto}</dd>
              </div>
              <div>
                <dt className="font-semibold">Como corrigir</dt>
                <dd>{c.exemplo.orientacao}</dd>
              </div>
            </dl>
            <p className="text-sm text-texto-suave">
              {formatarReais(c.valorEmJogo)}
              {c.valorEmJogo2027 !== null &&
                ` · Em 2027: ${formatarReais(c.valorEmJogo2027)}, simulado`}
              {" · "}
              {formatarData(c.primeiraEmissao)} a {formatarData(c.ultimaEmissao)}
              {c.situacao === "ignorada" && c.motivoParaIgnorar
                ? ` · Motivo: ${ROTULO_DO_MOTIVO_DE_IGNORAR[c.motivoParaIgnorar]}`
                : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              {acesso.podeEscrever && modo === "aberta" && (
                <>
                  <Botao disabled={desabilitado} onClick={() => resolver(c)}>
                    Marcar como resolvida
                  </Botao>
                  {podeIgnorar(eu.data?.papel, c.severidade) && (
                    <Botao
                      variante="secundario"
                      disabled={desabilitado}
                      onClick={() => setIgnorando(c)}
                    >
                      Ignorar…
                    </Botao>
                  )}
                </>
              )}
              {acesso.podeEscrever && modo !== "aberta" && (
                <Botao
                  variante="secundario"
                  disabled={desabilitado}
                  onClick={() => reabrirAgora(c)}
                >
                  Reabrir
                </Botao>
              )}
              {c.severidade !== "revisar" && (
                <LinkDePonte ponte={PONTES.avisarCliente} args={[c.clienteId, c.id]}>
                  Avisar o cliente
                </LinkDePonte>
              )}
              <Botao
                variante="secundario"
                aria-expanded={!!abertas[c.id]}
                onClick={() => setAbertas((a) => ({ ...a, [c.id]: !a[c.id] }))}
              >
                Ver as notas
              </Botao>
            </div>
            {abertas[c.id] && (
              <NotasDaCausa
                causaId={c.id}
                podeEscrever={acesso.podeEscrever}
                desabilitado={desabilitado}
              />
            )}
          </li>
        ))}
      </ul>

      <DialogoDeIgnorar
        aberto={ignorando !== null}
        aoFechar={() => setIgnorando(null)}
        opcoes={OPCOES}
        quantasNotas={ignorando?.notasAbertas}
        enviando={ignorar.isPending}
        erro={ignorar.error ? textoDoErroDaAnalise(ignorar.error) : null}
        aoConfirmar={(motivo) => ignorando && ignorarComMotivo(ignorando, motivo)}
      />
    </div>
  );
}
