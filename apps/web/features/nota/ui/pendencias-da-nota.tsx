"use client";

import { useCorrigirPendencia, useReabrirPendencia } from "@/features/analise";
import type { Pendencia } from "@/shared/contratos/v1-analise";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarNumero, formatarReais } from "@/shared/lib/formatar-decimal";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { ORDEM_DE_SEVERIDADE, ROTULO_SEVERIDADE } from "../model/rotulos";
import { Selo } from "./selo";

const SITUACAO: Record<Pendencia["situacao"], string> = {
  aberta: "Aberta",
  corrigida: "Corrigida",
  ignorada: "Ignorada",
  obsoleta: "Substituída por uma análise mais nova",
};

function ItemDaPendencia({ pendencia, podeAgir }: { pendencia: Pendencia; podeAgir: boolean }) {
  const corrigir = useCorrigirPendencia();
  const reabrir = useReabrirPendencia();
  const mutacao = pendencia.situacao === "corrigida" ? reabrir : corrigir;
  const sev = ROTULO_SEVERIDADE[pendencia.severidade];
  const d = pendencia.descricao;
  return (
    <li className="flex flex-col gap-2 border-b border-linha py-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <Selo tom={pendencia.severidade === "bloqueia" ? "erro" : "atencao"}>{sev.rotulo}</Selo>
        <span className="text-sm text-texto-suave">{sev.ajuda}</span>
        {pendencia.simulado && <Selo tom="info">Simulado</Selo>}
        {pendencia.situacao !== "aberta" && (
          <Selo tom="neutro">{SITUACAO[pendencia.situacao]}</Selo>
        )}
      </div>
      <h3 className="text-lg font-semibold">{d.titulo}</h3>
      <p>{d.oQueEstaErrado}</p>
      {(pendencia.declarado !== null || pendencia.motor !== null) &&
        pendencia.unidade === "reais" && (
          <p className="text-sm text-texto-suave">
            {pendencia.item !== null ? `Item ${pendencia.item}. ` : "Nota inteira. "}
            Declarado {formatarReais(pendencia.declarado)}, motor {formatarReais(pendencia.motor)}
            {pendencia.impacto !== null && <>, diferença de {formatarNumero(pendencia.impacto)}</>}.
          </p>
        )}
      <p className="text-sm text-texto-suave">
        <span className="font-semibold">Impacto:</span> {d.impacto}
      </p>
      {pendencia.dados.codigoDoMotor && (
        <p className="text-sm text-texto-suave">
          <span className="font-semibold">Código do motor:</span>{" "}
          <code>{pendencia.dados.codigoDoMotor}</code>
        </p>
      )}
      <p className="text-sm">
        <span className="font-semibold">Como corrigir:</span> {d.orientacao}
      </p>
      {podeAgir && (pendencia.situacao === "aberta" || pendencia.situacao === "corrigida") && (
        <div className="flex flex-wrap items-center gap-3">
          <Botao
            variante="secundario"
            carregando={mutacao.isPending}
            onClick={() => mutacao.mutate({ id: pendencia.id })}
          >
            {pendencia.situacao === "corrigida" ? "Reabrir" : "Marcar como corrigida"}
          </Botao>
        </div>
      )}
      {mutacao.isError && <Aviso tom="erro">{mensagemParaPessoa(mutacao.error)}</Aviso>}
    </li>
  );
}

export function PendenciasDaNota({
  pendencias,
  podeAgir,
  vazioDiz,
}: {
  pendencias: Pendencia[];
  podeAgir: boolean;
  /** Só a nota conforme diz "nenhuma pendência"; não apurado não pode soar tranquilo. */
  vazioDiz: string | null;
}) {
  const ordenadas = [...pendencias].sort(
    (a, b) => ORDEM_DE_SEVERIDADE.indexOf(a.severidade) - ORDEM_DE_SEVERIDADE.indexOf(b.severidade),
  );
  if (ordenadas.length === 0 && vazioDiz === null) return null;
  return (
    <Bloco aria-labelledby="titulo-pendencias" className="flex flex-col gap-2">
      <h2 id="titulo-pendencias" className="text-xl font-semibold">
        Pendências
      </h2>
      {ordenadas.length === 0 ? (
        <p className="text-texto-suave">{vazioDiz}</p>
      ) : (
        <ul>
          {ordenadas.map((p) => (
            <ItemDaPendencia key={p.id} pendencia={p} podeAgir={podeAgir} />
          ))}
        </ul>
      )}
    </Bloco>
  );
}
