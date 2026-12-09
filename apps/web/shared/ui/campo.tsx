"use client";

import { useId, useState } from "react";
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

const CLASSE_CONTROLE =
  "min-h-12 w-full rounded-campo border bg-superficie px-3.5 text-texto disabled:bg-fundo disabled:text-texto-fraco";

function classeDoControle(erro?: string) {
  return `${CLASSE_CONTROLE} ${erro ? "border-erro" : "border-borda-campo"}`;
}

function useIdsDoCampo(erro?: string, dica?: string) {
  const id = useId();
  const idErro = erro ? `${id}-erro` : undefined;
  const idDica = dica ? `${id}-dica` : undefined;
  const descricao = [idDica, idErro].filter(Boolean).join(" ") || undefined;
  return { id, idErro, idDica, descricao };
}

type PropsComuns = {
  rotulo: string;
  erro?: string | undefined;
  dica?: string | undefined;
  /** Algo ao lado do rótulo, como o link "Esqueci a senha". */
  aoLadoDoRotulo?: ReactNode;
};

function Moldura({
  id,
  rotulo,
  erro,
  idErro,
  dica,
  idDica,
  aoLadoDoRotulo,
  children,
}: PropsComuns & {
  id: string;
  idErro?: string | undefined;
  idDica?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {rotulo}
        </label>
        {aoLadoDoRotulo}
      </div>
      {children}
      {dica && (
        <p id={idDica} className="text-sm text-texto-fraco">
          {dica}
        </p>
      )}
      {erro && (
        <p id={idErro} role="alert" className="text-sm font-semibold text-erro">
          {erro}
        </p>
      )}
    </div>
  );
}

export function CampoTexto({
  rotulo,
  erro,
  dica,
  aoLadoDoRotulo,
  className = "",
  ...input
}: PropsComuns & Omit<InputHTMLAttributes<HTMLInputElement>, "id">) {
  const ids = useIdsDoCampo(erro, dica);
  return (
    <Moldura {...ids} rotulo={rotulo} erro={erro} dica={dica} aoLadoDoRotulo={aoLadoDoRotulo}>
      <input
        id={ids.id}
        aria-invalid={erro ? true : undefined}
        aria-describedby={ids.descricao}
        className={`${classeDoControle(erro)} ${className}`}
        {...input}
      />
    </Moldura>
  );
}

export function CampoAreaDeTexto({
  rotulo,
  erro,
  dica,
  aoLadoDoRotulo,
  rows = 4,
  ...area
}: PropsComuns & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">) {
  const ids = useIdsDoCampo(erro, dica);
  return (
    <Moldura {...ids} rotulo={rotulo} erro={erro} dica={dica} aoLadoDoRotulo={aoLadoDoRotulo}>
      <textarea
        id={ids.id}
        rows={rows}
        aria-invalid={erro ? true : undefined}
        aria-describedby={ids.descricao}
        className={`${classeDoControle(erro)} min-h-24 py-2.5`}
        {...area}
      />
    </Moldura>
  );
}

export function CampoSenha({
  rotulo,
  erro,
  dica,
  aoLadoDoRotulo,
  ...input
}: PropsComuns & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type">) {
  const ids = useIdsDoCampo(erro, dica);
  const [visivel, setVisivel] = useState(false);
  return (
    <Moldura {...ids} rotulo={rotulo} erro={erro} dica={dica} aoLadoDoRotulo={aoLadoDoRotulo}>
      <div className="relative">
        <input
          id={ids.id}
          type={visivel ? "text" : "password"}
          aria-invalid={erro ? true : undefined}
          aria-describedby={ids.descricao}
          className={`${classeDoControle(erro)} pr-24`}
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          aria-label={visivel ? "Ocultar senha" : "Mostrar senha"}
          className="absolute top-0.5 right-0.5 min-h-11 cursor-pointer rounded-md px-3 text-sm font-semibold text-primaria hover:bg-primaria-clara"
        >
          {visivel ? "Ocultar" : "Mostrar"}
        </button>
      </div>
    </Moldura>
  );
}

export function CampoSelecao({
  rotulo,
  erro,
  dica,
  aoLadoDoRotulo,
  children,
  ...selecao
}: PropsComuns & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">) {
  const ids = useIdsDoCampo(erro, dica);
  return (
    <Moldura {...ids} rotulo={rotulo} erro={erro} dica={dica} aoLadoDoRotulo={aoLadoDoRotulo}>
      <select
        id={ids.id}
        aria-invalid={erro ? true : undefined}
        aria-describedby={ids.descricao}
        className={classeDoControle(erro)}
        {...selecao}
      >
        {children}
      </select>
    </Moldura>
  );
}

export function CampoMarcacao({
  rotulo,
  erro,
  className = "",
  ...input
}: { rotulo: ReactNode; erro?: string | undefined } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "id" | "type"
>) {
  const ids = useIdsDoCampo(erro);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-11 items-start gap-3">
        <input
          id={ids.id}
          type="checkbox"
          aria-invalid={erro ? true : undefined}
          aria-describedby={ids.descricao}
          className={`mt-2.5 size-5 shrink-0 accent-primaria ${className}`}
          {...input}
        />
        <label htmlFor={ids.id} className="py-2">
          {rotulo}
        </label>
      </div>
      {erro && (
        <p id={ids.idErro} role="alert" className="text-sm font-semibold text-erro">
          {erro}
        </p>
      )}
    </div>
  );
}
