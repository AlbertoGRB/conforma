export type BarraDoMes = {
  rotulo: string;
  /** Pontos-base (0 a 10000); null = mês sem nota conferida. */
  valorBp: number | null;
  /** O valor já escrito ("97,3%"), vindo das regras de apresentação. */
  texto: string;
  atual?: boolean;
};

/**
 * Barras na cor primária (contraste 9,4 sobre branco; o azul-claro do protótipo dava 1,96).
 * Cada barra traz o valor escrito; mês sem nota é um traço com o texto "sem notas", nunca uma
 * barra de 0%.
 */
export function BarrasPorMes({ rotulo, barras }: { rotulo: string; barras: BarraDoMes[] }) {
  return (
    <ol aria-label={rotulo} className="m-0 flex list-none items-end gap-3 p-0">
      {barras.map((b) => (
        <li key={b.rotulo} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <span className={`text-sm tabular-nums ${b.atual ? "font-bold" : "font-medium"}`}>
            {b.texto}
          </span>
          <div className="flex h-24 w-full items-end justify-center">
            {b.valorBp === null ? (
              <span aria-hidden="true" className="h-0.5 w-full bg-borda-campo" />
            ) : (
              <span
                aria-hidden="true"
                className="w-full rounded-t-campo bg-primaria"
                style={{ height: `${Math.max(2, Math.round(b.valorBp / 100))}%` }}
              />
            )}
          </div>
          {b.valorBp === null && <span className="text-xs text-texto-suave">sem notas</span>}
          <span className={`text-xs ${b.atual ? "font-bold text-texto" : "text-texto-suave"}`}>
            {b.rotulo}
            {b.atual && " (atual)"}
          </span>
        </li>
      ))}
    </ol>
  );
}
