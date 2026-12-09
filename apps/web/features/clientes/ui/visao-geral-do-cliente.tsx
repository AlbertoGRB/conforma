"use client";

import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import {
  formatarConformidade,
  formatarReais,
  mesCurto,
  QuatroNumeros,
  rotuloDaCompetencia,
  SeloDeSeveridade,
  textoDaCausa,
  textoDoFaltando,
  ultimasCompetencias,
  useCausas,
  useFaltando,
  usePlacarDoCliente,
  useSerieDeConformidade,
  useSimplesDoCliente,
} from "@/features/analise";
import { Aviso } from "@/shared/ui/aviso";
import { BarrasPorMes } from "@/shared/ui/barras-por-mes";
import { Botao } from "@/shared/ui/botao";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import type { Regime } from "@/shared/contratos/v1";

export function VisaoGeralDoCliente({
  clienteId,
  regime,
  competencia,
  aoIrParaAba,
  agora = new Date(),
}: {
  clienteId: string;
  regime: Regime | null;
  competencia: string;
  aoIrParaAba: (aba: string) => void;
  agora?: Date;
}) {
  const placar = usePlacarDoCliente(clienteId, competencia);
  const anterior = usePlacarDoCliente(
    clienteId,
    ultimasCompetencias(2, new Date(`${competencia}-15T12:00:00Z`))[1],
  );
  const meses = ultimasCompetencias(6, new Date(`${competencia}-15T12:00:00Z`)).reverse();
  const serie = useSerieDeConformidade(meses, clienteId);
  const causas = useCausas({
    clienteId,
    situacao: "aberta",
    ordem: "notas",
    pagina: 1,
    porPagina: 5,
  });
  const faltando = useFaltando({ clienteId, situacao: "aberta", pagina: 1, porPagina: 1 });
  const simples = useSimplesDoCliente(clienteId);
  void agora;

  const ehSimples = regime === "simples" || regime === null;
  const faltaAtividade = ehSimples && simples.data && simples.data.cAtivSN === null;
  const faltaAliquota =
    ehSimples &&
    simples.data &&
    simples.data.cAtivSN !== null &&
    !simples.data.aliquotas.some((a) => a.competencia === competencia);
  const primeiraFaltando = faltando.data?.dados[0];

  return (
    <div className="flex flex-col gap-6">
      {primeiraFaltando && (
        <Aviso tom="atencao" titulo="Nota faltando">
          <p>{textoDoFaltando(primeiraFaltando)}</p>
          <div className="mt-2">
            <Botao variante="secundario" onClick={() => aoIrParaAba("link-de-envio")}>
              Pedir ao cliente
            </Botao>
          </div>
        </Aviso>
      )}
      {(faltaAtividade || faltaAliquota) && (
        <Aviso tom="atencao">
          <p>
            {faltaAtividade
              ? "Falta informar a atividade"
              : `Falta informar a alíquota de ${rotuloDaCompetencia(competencia)}`}{" "}
            para conferir o IBS e a CBS.
          </p>
          <div className="mt-2">
            <Botao variante="secundario" onClick={() => aoIrParaAba("simples")}>
              Informar
            </Botao>
          </div>
        </Aviso>
      )}

      <section aria-label="Números do mês" className="flex flex-col gap-2">
        {placar.isPending ? (
          <Carregando texto="Carregando os números…" />
        ) : placar.isError ? (
          <EstadoErro
            mensagem={mensagemParaPessoa(placar.error)}
            aoTentarDeNovo={() => placar.refetch()}
          />
        ) : (
          <QuatroNumeros
            atual={placar.data.placar}
            anterior={anterior.data?.placar}
            competencia={competencia}
          />
        )}
      </section>

      <section aria-label="Conformidade mês a mês" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Conformidade mês a mês</h2>
        {serie.some((s) => s.isPending) ? (
          <Carregando texto="Carregando os meses…" />
        ) : serie.some((s) => s.isError) ? (
          <EstadoErro
            mensagem="Não conseguimos carregar os meses."
            aoTentarDeNovo={() => serie.forEach((s) => s.isError && void s.refetch())}
          />
        ) : (
          <BarrasPorMes
            rotulo="Conformidade mês a mês"
            barras={meses.map((m, i) => {
              const bp = serie[i]?.data?.conformidadeBp ?? null;
              return {
                rotulo: mesCurto(m),
                valorBp: bp,
                texto: formatarConformidade(bp),
                atual: m === competencia,
              };
            })}
          />
        )}
      </section>

      <section aria-label="Erros que mais se repetem" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Erros que mais se repetem</h2>
        {causas.isPending ? (
          <Carregando texto="Carregando as causas…" />
        ) : causas.isError ? (
          <EstadoErro
            mensagem={mensagemParaPessoa(causas.error)}
            aoTentarDeNovo={() => causas.refetch()}
          />
        ) : causas.data.dados.length === 0 ? (
          <EstadoVazio
            titulo="Nenhuma pendência aberta"
            texto="Quando uma nota tiver problema, a causa aparece aqui."
          />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {causas.data.dados.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3">
                <SeloDeSeveridade severidade={c.severidade} />
                <span className="font-semibold">{c.exemplo.titulo}</span>
                <span className="text-texto-suave">
                  {textoDaCausa(c.severidade, c.notasAbertas)}
                </span>
                <span className="text-texto-suave">{formatarReais(c.valorEmJogo)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
