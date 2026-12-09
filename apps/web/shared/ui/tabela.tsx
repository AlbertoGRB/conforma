import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";

export function Tabela({
  legenda,
  larguraMinima = 720,
  children,
}: {
  legenda: string;
  larguraMinima?: number;
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse tabular-nums" style={{ minWidth: larguraMinima }}>
        <caption className="sr-only">{legenda}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className = "", ...resto }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={`border-b border-borda px-3 py-3 text-left text-sm font-semibold text-texto-suave first:pl-0 last:pr-0 ${className}`}
      {...resto}
    />
  );
}

export function Td({ className = "", ...resto }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={`border-b border-linha px-3 py-3 align-middle first:pl-0 last:pr-0 ${className}`}
      {...resto}
    />
  );
}
