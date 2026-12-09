import type { ReactNode } from "react";
import { Botao } from "./botao";

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-8 text-texto-suave">
      <span
        aria-hidden="true"
        className="size-5 rounded-full border-2 border-primaria-borda border-t-primaria motion-safe:animate-spin"
      />
      <span>{texto}</span>
    </div>
  );
}

export function EstadoVazio({
  titulo,
  texto,
  acao,
}: {
  titulo: string;
  texto?: string;
  acao?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {texto && <p className="max-w-md text-texto-suave">{texto}</p>}
      {acao}
    </div>
  );
}

export function EstadoErro({
  mensagem,
  aoTentarDeNovo,
}: {
  mensagem: string;
  aoTentarDeNovo?: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-8">
      <p className="font-semibold text-erro">{mensagem}</p>
      {aoTentarDeNovo && (
        <Botao variante="secundario" onClick={aoTentarDeNovo}>
          Tentar de novo
        </Botao>
      )}
    </div>
  );
}

export function SemPermissao({ texto }: { texto?: string }) {
  return (
    <EstadoVazio
      titulo="Você não tem acesso a esta parte"
      texto={texto ?? "Peça a quem é dono do escritório para mudar o seu acesso."}
    />
  );
}
