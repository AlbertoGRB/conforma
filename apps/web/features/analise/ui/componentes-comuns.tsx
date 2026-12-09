"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Placar } from "@/shared/contratos/v1-analise";
import { CampoSelecao } from "@/shared/ui/campo";
import { Botao, classeDoBotao, type VarianteDoBotao } from "@/shared/ui/botao";
import { useContaSomenteLeitura } from "@/features/plano";
import { useEu } from "@/features/sessao";
import {
  podeEscrever,
  RAZAO_DA_CONTA_SOMENTE_LEITURA,
  TEXTO_DE_LEITURA,
} from "../model/permissoes";
import {
  competenciaAtual,
  formatarConformidade,
  formatarReais,
  mesEmFechamento,
  nomeDoMes,
  rotuloDaCompetencia,
  ultimasCompetencias,
} from "../model/apresentacao";
import type { Ponte } from "../model/pontes";

/** "Período": os últimos 12 meses, do mais recente para o mais antigo. */
export function SeletorDePeriodo({
  valor,
  aoMudar,
  agora = new Date(),
  comTodos = false,
}: {
  valor: string;
  aoMudar: (competencia: string) => void;
  agora?: Date;
  /** Oferece "Todos os meses" (valor vazio). */
  comTodos?: boolean;
}) {
  const opcoes = ultimasCompetencias(12, agora);
  if (valor && !opcoes.includes(valor)) opcoes.push(valor);
  return (
    <CampoSelecao rotulo="Período" value={valor} onChange={(e) => aoMudar(e.target.value)}>
      {comTodos && <option value="">Todos os meses</option>}
      {opcoes.map((c) => (
        <option key={c} value={c}>
          {rotuloDaCompetencia(c)}
        </option>
      ))}
    </CampoSelecao>
  );
}

/**
 * Do dia 1 ao 20 a tela abre no mês do fechamento (spec 021). O selo diz isso e leva ao mês
 * corrente; some quando a tela mostra outro mês.
 */
export function SeloDoFechamento({
  competencia,
  aoMudar,
  agora = new Date(),
}: {
  competencia: string;
  aoMudar: (competencia: string) => void;
  agora?: Date;
}) {
  const fechamento = mesEmFechamento(agora);
  if (fechamento === null || competencia !== fechamento) return null;
  const corrente = competenciaAtual(agora);
  return (
    <p className="flex max-w-full shrink-0 flex-wrap items-center gap-x-1 text-sm">
      <span className="font-semibold">Fechamento de {nomeDoMes(fechamento)}</span>
      <span aria-hidden="true">·</span>
      <Botao variante="texto" onClick={() => aoMudar(corrente)}>
        Ver {nomeDoMes(corrente)}, em andamento
      </Botao>
    </p>
  );
}

/** Link para uma tela de outra frente. Ponte desligada vira texto "em breve" (aria-disabled). */
export function LinkDePonte<Args extends unknown[]>({
  ponte,
  args,
  variante = "secundario",
  className = "",
  children,
}: {
  ponte: Ponte<Args>;
  args: Args;
  variante?: VarianteDoBotao;
  className?: string;
  children: ReactNode;
}) {
  if (!ponte.ativa) {
    return (
      <span
        aria-disabled="true"
        className={classeDoBotao("secundario", `opacity-60 cursor-not-allowed ${className}`)}
      >
        {children} <span className="text-xs">(em breve)</span>
      </span>
    );
  }
  return (
    <Link href={ponte.caminho(...args)} className={classeDoBotao(variante, className)}>
      {children}
    </Link>
  );
}

/** Quem pode escrever agora, e por que não (texto para a tela). */
export function useAcessoDeEscrita(): {
  podeEscrever: boolean;
  somenteLeitura: boolean;
  contaSuspensa: boolean;
  /** Botão desabilitado: a razão escrita ao lado. */
  razao: string | null;
} {
  const eu = useEu();
  const suspensa = useContaSomenteLeitura();
  const papel = eu.data?.papel;
  const pode = podeEscrever(papel);
  return {
    podeEscrever: pode,
    somenteLeitura: !pode,
    contaSuspensa: pode && suspensa,
    razao: !pode ? TEXTO_DE_LEITURA : suspensa ? RAZAO_DA_CONTA_SOMENTE_LEITURA : null,
  };
}

/** Os quatro números do painel e do cliente. Nunca "0%" nem "R$ 0,00" onde não foi apurado. */
export function QuatroNumeros({
  atual,
  anterior,
  competencia,
}: {
  atual: Placar;
  anterior?: Placar | undefined;
  competencia: string;
}) {
  const semNotas = atual.notasConferidas === 0;
  const diferenca = anterior ? atual.notasConferidas - anterior.notasConferidas : null;
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="flex flex-col gap-1">
        <dt className="text-sm text-texto-suave">Notas conferidas</dt>
        <dd className="text-3xl font-semibold tabular-nums">{atual.notasConferidas}</dd>
        {diferenca !== null && (
          <dd className="text-sm text-texto-suave">
            {diferenca === 0
              ? "Igual ao mês anterior"
              : `${Math.abs(diferenca)} a ${diferenca > 0 ? "mais" : "menos"} que no mês anterior`}
          </dd>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-sm text-texto-suave">Conformidade</dt>
        <dd className="text-3xl font-semibold tabular-nums">
          {formatarConformidade(atual.conformidadeBp)}
        </dd>
        {semNotas && (
          <dd className="text-sm text-texto-suave">
            Ainda não há notas conferidas em {rotuloDaCompetencia(competencia)}
          </dd>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-sm text-texto-suave">Pendências abertas</dt>
        <dd className="text-3xl font-semibold tabular-nums">{atual.abertas}</dd>
        <dd className="text-sm text-texto-suave">
          {atual.porSeveridade.bloqueia.abertas} bloqueiam · {atual.porSeveridade.corrigir.abertas}{" "}
          corrigir · {atual.porSeveridade.revisar.abertas} revisar
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-sm text-texto-suave">Valor em jogo</dt>
        <dd className="text-3xl font-semibold tabular-nums">{formatarReais(atual.valorEmJogo)}</dd>
        <dd className="text-sm text-texto-suave">
          {atual.valorEmJogo2027 === null
            ? "Em 2027: ainda não calculado"
            : `Em 2027: ${formatarReais(atual.valorEmJogo2027)}, simulado, projeção parcial`}
        </dd>
      </div>
    </dl>
  );
}
