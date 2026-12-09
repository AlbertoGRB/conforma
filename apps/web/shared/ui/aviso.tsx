import type { ReactNode } from "react";

export type TomDoAviso = "info" | "atencao" | "erro" | "sucesso";

const TONS: Record<TomDoAviso, string> = {
  info: "border-primaria-borda bg-primaria-clara text-primaria-texto",
  atencao: "border-atencao/40 bg-atencao-fundo text-atencao",
  erro: "border-erro/40 bg-erro-fundo text-erro",
  sucesso: "border-sucesso/40 bg-sucesso-fundo text-sucesso",
};

export function Aviso({
  tom = "info",
  titulo,
  children,
}: {
  tom?: TomDoAviso;
  titulo?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={tom === "erro" ? "alert" : "status"}
      className={`rounded-bloco border px-4 py-3 text-sm ${TONS[tom]}`}
    >
      {titulo && <p className="font-semibold">{titulo}</p>}
      <div>{children}</div>
    </div>
  );
}
