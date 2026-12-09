import type { Paginacao as DadosDePaginacao } from "@/shared/contratos/v1";
import { Botao } from "./botao";

export function Paginacao({
  paginacao,
  aoMudar,
  ocupado = false,
}: {
  paginacao: DadosDePaginacao;
  aoMudar: (pagina: number) => void;
  ocupado?: boolean;
}) {
  const { total, pagina, porPagina, totalDePaginas, temMais } = paginacao;
  const primeiro = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const ultimo = Math.min(pagina * porPagina, total);

  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-3 pt-4">
      <p className="text-sm text-texto-suave" aria-live="polite">
        {primeiro} a {ultimo} de {total} · página {pagina} de {Math.max(totalDePaginas, 1)}
      </p>
      <div className="flex gap-2">
        <Botao
          variante="secundario"
          disabled={pagina <= 1 || ocupado}
          onClick={() => aoMudar(pagina - 1)}
        >
          Anterior
        </Botao>
        <Botao
          variante="secundario"
          disabled={!temMais || ocupado}
          onClick={() => aoMudar(pagina + 1)}
        >
          Próxima
        </Botao>
      </div>
    </nav>
  );
}
