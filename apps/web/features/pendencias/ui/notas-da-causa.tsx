"use client";

import { useState } from "react";
import type { Pendencia } from "@/shared/contratos/v1-analise";
import { formatarData } from "@/shared/lib/formatacao";
import {
  formatarDecimalDeAliquota,
  formatarReais,
  LinkDePonte,
  numeroComPontos,
  PONTES,
  rotuloDoModelo,
  textoDoErroDaAnalise,
  useCorrigirPendencia,
  useIgnorarPendencia,
  usePendenciasDaCausa,
  useReabrirPendencia,
} from "@/features/analise";
import { Botao } from "@/shared/ui/botao";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { Paginacao } from "@/shared/ui/paginacao";
import { ROTULO_DO_MOTIVO_DE_IGNORAR } from "../model/filtros";
import { DialogoDeIgnorar } from "./dialogo-de-ignorar";

const OPCOES = Object.entries(ROTULO_DO_MOTIVO_DE_IGNORAR).map(([valor, texto]) => ({
  valor,
  texto,
}));

function valor(p: Pendencia, v: string | null): string {
  if (v === null) return "—";
  return p.unidade === "percentual" ? formatarDecimalDeAliquota(v) : formatarReais(v);
}

/** "Ver as N notas": lê só campos de apresentação; `dados` não é renderizado. */
export function NotasDaCausa({
  causaId,
  podeEscrever,
  desabilitado,
}: {
  causaId: string;
  podeEscrever: boolean;
  desabilitado: boolean;
}) {
  const [pagina, setPagina] = useState(1);
  const lista = usePendenciasDaCausa(causaId, { pagina, porPagina: 20 });
  const corrigir = useCorrigirPendencia();
  const reabrir = useReabrirPendencia();
  const ignorar = useIgnorarPendencia();
  const [alvo, setAlvo] = useState<Pendencia | null>(null);
  const erro = corrigir.error ?? reabrir.error ?? ignorar.error;

  if (lista.isPending) return <Carregando texto="Carregando as notas…" />;
  if (lista.isError)
    return (
      <EstadoErro
        mensagem={textoDoErroDaAnalise(lista.error)}
        aoTentarDeNovo={() => lista.refetch()}
      />
    );

  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Notas da causa" className="m-0 flex list-none flex-col gap-3 p-0">
        {lista.data.dados.map((p) => (
          <li key={p.id} className="flex flex-col gap-1 border-t border-linha pt-3">
            <p className="font-semibold">
              {rotuloDoModelo(p.nota.modelo)} {numeroComPontos(p.nota.numero)} · emitida em{" "}
              {formatarData(p.nota.emitidaEm)}
            </p>
            <p className="text-sm text-texto-suave">
              {p.item !== null ? `Item ${p.item}` : "Nota inteira"}
              {p.campo ? ` · ${p.campo}` : ""} · situação: {p.situacao}
              {p.motivoParaIgnorar ? ` (${ROTULO_DO_MOTIVO_DE_IGNORAR[p.motivoParaIgnorar]})` : ""}
            </p>
            {(p.declarado !== null || p.motor !== null) && (
              <p className="text-sm">
                Declarado: {valor(p, p.declarado)} · O motor calculou: {valor(p, p.motor)}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {podeEscrever && p.situacao === "aberta" && (
                <>
                  <Botao
                    variante="secundario"
                    disabled={desabilitado}
                    onClick={() => corrigir.mutate({ id: p.id })}
                  >
                    Marcar como corrigida
                  </Botao>
                  <Botao variante="secundario" disabled={desabilitado} onClick={() => setAlvo(p)}>
                    Ignorar…
                  </Botao>
                </>
              )}
              {podeEscrever && (p.situacao === "corrigida" || p.situacao === "ignorada") && (
                <Botao
                  variante="secundario"
                  disabled={desabilitado}
                  onClick={() => reabrir.mutate({ id: p.id })}
                >
                  Reabrir
                </Botao>
              )}
              <LinkDePonte ponte={PONTES.nota} args={[p.notaId]} variante="texto">
                Abrir a nota
              </LinkDePonte>
            </div>
          </li>
        ))}
      </ul>
      {erro && (
        <p role="alert" className="font-semibold text-erro">
          {textoDoErroDaAnalise(erro)}
        </p>
      )}
      <Paginacao paginacao={lista.data.paginacao} ocupado={lista.isFetching} aoMudar={setPagina} />
      <DialogoDeIgnorar
        aberto={alvo !== null}
        aoFechar={() => setAlvo(null)}
        opcoes={OPCOES}
        quantasNotas={1}
        enviando={ignorar.isPending}
        erro={ignorar.error ? textoDoErroDaAnalise(ignorar.error) : null}
        aoConfirmar={(motivo) =>
          alvo &&
          ignorar.mutate(
            { id: alvo.id, motivo: motivo as keyof typeof ROTULO_DO_MOTIVO_DE_IGNORAR },
            { onSuccess: () => setAlvo(null) },
          )
        }
      />
    </div>
  );
}
