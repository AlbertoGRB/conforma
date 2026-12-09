import { compor } from "@conforma/dominio/relatorio";
import type { Severidade } from "@conforma/dominio/analise";
import type { DadosDoRelatorio } from "@conforma/dominio/relatorio";
import { Selo } from "@/shared/ui/marca";

const TOM_DA_SEVERIDADE: Record<Severidade, "atencao" | "info" | "neutro"> = {
  bloqueia: "atencao",
  corrigir: "info",
  revisar: "neutro",
};

/**
 * Desenha a saída de `compor`, a mesma que o PDF usa. Nenhuma conta nem texto novo nasce aqui:
 * se a prévia e o PDF divergirem, o erro está na composição, não na tela.
 */
export function PreviaDoRelatorio({ dados }: { dados: DadosDoRelatorio }) {
  const c = compor(dados);

  return (
    <article
      aria-label="Prévia do relatório"
      className="flex flex-col gap-6 rounded-bloco border border-borda bg-superficie p-5 sm:p-8"
    >
      <header className="flex flex-wrap items-center gap-4 border-b border-linha pb-5">
        <span
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-campo text-lg font-bold text-white"
          style={{ backgroundColor: c.cabecalho.corHex }}
        >
          {c.cabecalho.iniciais}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-semibold" style={{ color: c.cabecalho.corHex }}>
            {c.cabecalho.escritorio}
          </p>
          <h2 className="text-2xl font-semibold">{c.cabecalho.titulo}</h2>
          <p className="text-texto-suave">
            {c.cabecalho.competencia} · {c.cabecalho.cliente} · {c.cabecalho.cnpj}
          </p>
        </div>
      </header>

      {c.faixa && (
        <p className="rounded-campo border border-atencao/40 bg-atencao-fundo px-4 py-2 text-sm font-semibold text-atencao">
          {c.faixa}
        </p>
      )}

      {c.avisos.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-texto-suave">
          {c.avisos.map((aviso) => (
            <li key={aviso}>Aviso: {aviso}</li>
          ))}
        </ul>
      )}

      {c.placar && (
        <section aria-label="Placar" className="flex flex-col gap-1">
          <p className="text-5xl font-semibold tabular-nums">{c.placar.percentual}</p>
          <p className="text-texto-suave">{c.placar.frase}</p>
          {c.placar.comparacao && <p className="text-sm text-texto-suave">{c.placar.comparacao}</p>}
        </section>
      )}

      {c.cartoes.length > 0 && (
        <dl className="grid gap-3 sm:grid-cols-2">
          {c.cartoes.map((cartao) => (
            <div key={cartao.rotulo} className="rounded-campo border border-borda px-4 py-3">
              <dt className="text-sm text-texto-suave">{cartao.rotulo}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{cartao.valor}</dd>
            </div>
          ))}
        </dl>
      )}

      {c.foraDaConferencia.length > 0 && (
        <section
          aria-label="Fora da conferência"
          className="rounded-campo border border-dashed border-texto-fraco px-4 py-3"
        >
          <h3 className="font-semibold">Fora da conferência</h3>
          <p className="text-sm text-texto-suave">Estas notas não entram no percentual.</p>
          <ul className="mt-1 list-disc pl-5">
            {c.foraDaConferencia.map((linha) => (
              <li key={linha}>{linha}</li>
            ))}
          </ul>
        </section>
      )}

      {c.valorEmJogo && (
        <section aria-label="Valor em jogo" className="flex flex-col gap-1">
          <h3 className="font-semibold">Valor em jogo</h3>
          <p className="text-lg font-semibold">{c.valorEmJogo.principal}</p>
          <p className="text-sm text-texto-suave">{c.valorEmJogo.explicacao}</p>
          {c.valorEmJogo.projecao2027 && <p>{c.valorEmJogo.projecao2027}</p>}
          {c.valorEmJogo.conferido && <p>{c.valorEmJogo.conferido}</p>}
          {c.valorEmJogo.notaSimulada && (
            <p className="text-sm text-texto-suave">{c.valorEmJogo.notaSimulada}</p>
          )}
        </section>
      )}

      {c.pendencias && (
        <section aria-label="Pendências" className="flex flex-col gap-3">
          <h3 className="font-semibold">Pendências</h3>
          {c.pendencias.vazio && <p>{c.pendencias.vazio}</p>}
          {c.pendencias.itens.length > 0 && (
            <ol className="flex flex-col gap-3">
              {c.pendencias.itens.map((item, i) => {
                const severidade = dados.causas[i]?.severidade;
                return (
                  <li key={`${item.titulo}-${i}`} className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{item.titulo}</span>
                      <Selo tom={severidade ? TOM_DA_SEVERIDADE[severidade] : "neutro"}>
                        {item.severidade}
                      </Selo>
                      {item.simulado && <Selo tom="info">simulado</Selo>}
                    </div>
                    <p className="text-sm text-texto-suave">
                      {item.quantidade}
                      {item.valor ? ` · ${item.valor}` : ""}
                    </p>
                    <p>{item.comoCorrigir}</p>
                  </li>
                );
              })}
            </ol>
          )}
          {c.pendencias.restantes && <p className="text-sm">{c.pendencias.restantes}</p>}
        </section>
      )}

      {c.faltando && (
        <section aria-label="Nota faltando" className="flex flex-col gap-1">
          <h3 className="font-semibold">Nota faltando</h3>
          <ul className="list-disc pl-5">
            {c.faltando.itens.map((linha) => (
              <li key={linha}>{linha}</li>
            ))}
          </ul>
          {c.faltando.restantes && <p className="text-sm">{c.faltando.restantes}</p>}
        </section>
      )}

      {c.recado && (
        <section
          aria-label="Recado do escritório"
          className="rounded-campo border border-borda bg-fundo px-4 py-3"
        >
          <p className="whitespace-pre-line">{c.recado.texto}</p>
          <p className="mt-2 text-sm font-semibold">{c.recado.assinatura}</p>
        </section>
      )}

      {c.anexo && (
        <section aria-label="Anexo de notas" className="flex flex-col gap-2">
          <h3 className="font-semibold">Anexo de notas</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-sm tabular-nums">
              <caption className="sr-only">Notas com pendência aberta</caption>
              <thead>
                <tr>
                  {["Modelo", "Número", "Série", "Emissão", "Situação", "Gravidade"].map((t) => (
                    <th
                      key={t}
                      scope="col"
                      className="border-b border-borda py-2 pr-3 text-left font-semibold text-texto-suave"
                    >
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.anexo.linhas.map((l, i) => (
                  <tr key={`${l.modelo}-${l.numero}-${l.serie}-${i}`}>
                    <td className="border-b border-linha py-2 pr-3">{l.modelo}</td>
                    <td className="border-b border-linha py-2 pr-3">{l.numero}</td>
                    <td className="border-b border-linha py-2 pr-3">{l.serie}</td>
                    <td className="border-b border-linha py-2 pr-3">{l.emitidaEm}</td>
                    <td className="border-b border-linha py-2 pr-3">{l.situacao}</td>
                    <td className="border-b border-linha py-2 pr-3">{l.severidade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {c.anexo.restantes && <p className="text-sm">{c.anexo.restantes}</p>}
        </section>
      )}

      <footer className="flex flex-col gap-0.5 border-t border-linha pt-4 text-sm text-texto-suave">
        {c.rodape.map((linha) => (
          <p key={linha}>{linha}</p>
        ))}
      </footer>
    </article>
  );
}
