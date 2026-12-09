"use client";

import { useState } from "react";
import type { ConviteEnviado } from "@/shared/contratos/v1";
import { Botao } from "@/shared/ui/botao";

/**
 * O link do convite no ambiente de teste (`CONVITE_COM_LINK`): aparece uma vez, logo depois de
 * convidar ou reenviar, para o dono mandar por outro canal quando o e-mail não chega.
 */
export function LinkDoConvite({
  convite,
  aoFechar,
}: {
  convite: ConviteEnviado & { link: string };
  aoFechar: () => void;
}) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(convite.link);
      setCopiado(true);
    } catch {
      // sem permissão de área de transferência, o campo continua selecionável
    }
  }

  return (
    <section
      aria-label="Convite para copiar"
      className="flex flex-col gap-3 rounded-bloco border border-primaria-borda bg-primaria-clara px-4 py-3 text-primaria-texto"
    >
      <p className="font-semibold">
        {convite.emailEnviado
          ? `Convite enviado para ${convite.email}.`
          : `O e-mail para ${convite.email} não saiu, mas o convite está criado.`}
      </p>
      <p>
        Copie o link e mande para a pessoa por outro canal, como o WhatsApp. Ele só aparece agora,
        vale uma vez e por 7 dias, e só funciona para quem criar o acesso com o e-mail{" "}
        {convite.email}.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          readOnly
          value={convite.link}
          aria-label="Link do convite"
          onFocus={(e) => e.target.select()}
          className="min-h-11 min-w-0 flex-1 rounded-campo border border-borda-campo bg-superficie px-3 text-texto"
        />
        <Botao onClick={copiar}>{copiado ? "Link copiado" : "Copiar link"}</Botao>
        <Botao variante="texto" onClick={aoFechar}>
          Fechar
        </Botao>
      </div>
    </section>
  );
}
