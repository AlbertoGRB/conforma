"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Avatar } from "@/shared/ui/marca";
import { problemaDoLogo, TIPOS_DO_LOGO } from "../model/documentos";

export function CampoLogo({
  nome,
  logoUrl,
  cor,
  erro: erroDoServidor,
  aoEscolher,
  desabilitado = false,
}: {
  nome: string;
  logoUrl?: string | null | undefined;
  cor?: string | null | undefined;
  /** Erro que veio do servidor para o campo `arquivo`. */
  erro?: string | undefined;
  aoEscolher: (arquivo: File | null) => void;
  desabilitado?: boolean;
}) {
  const id = useId();
  const [escolhido, setEscolhido] = useState<string>();
  const [erro, setErro] = useState<string>();

  function aoMudar(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    const problema = problemaDoLogo(arquivo);
    setErro(problema);
    setEscolhido(problema ? undefined : arquivo.name);
    aoEscolher(problema ? null : arquivo);
  }

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-bloco border border-dashed border-borda-campo p-4">
      {logoUrl ? (
        // URL assinada e temporária do Storage; o next/image pediria o domínio no next.config.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt="Logo atual do escritório"
          className="size-12 rounded-bloco object-contain"
        />
      ) : (
        <Avatar nome={nome || "Escritório"} cor={cor} quadrado tamanho={48} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor={id} className="text-sm font-semibold">
          Logo do escritório
        </label>
        <input
          id={id}
          type="file"
          accept={TIPOS_DO_LOGO.join(",")}
          onChange={aoMudar}
          disabled={desabilitado}
          aria-describedby={`${id}-ajuda`}
          className="text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-campo file:border file:border-borda-campo file:bg-superficie file:px-4 file:font-semibold"
        />
        <p id={`${id}-ajuda`} className="text-sm text-texto-fraco">
          PNG, JPG ou SVG, até 1 MB. Sem logo, usamos as iniciais.
          {escolhido && ` Escolhido: ${escolhido}.`}
        </p>
        {(erro ?? erroDoServidor) && (
          <p role="alert" className="text-sm font-semibold text-erro">
            {erro ?? erroDoServidor}
          </p>
        )}
      </div>
    </div>
  );
}
