"use client";

import type { Aviso } from "@/shared/contratos/v1-aviso";
import { formatarDataHora } from "@/shared/lib/formatacao";
import { LinkBotao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { useAcompanharAviso } from "../hooks/use-aviso";
import { AJUDA_DA_SITUACAO, fraseDaFalha, ROTULO_DA_SITUACAO } from "../model/frases";

function saiAs(iso: string): string {
  const [data, hora] = formatarDataHora(iso).split(" ");
  return `Sai às ${hora} de ${data}.`;
}

export function AcompanhamentoDoAviso({
  inicial,
  clienteId,
}: {
  inicial: Aviso;
  clienteId: string;
}) {
  const { data: aviso } = useAcompanharAviso(inicial);
  const ajuda = AJUDA_DA_SITUACAO[aviso.situacao];
  return (
    <Bloco aria-labelledby="titulo-acompanhamento" className="flex flex-col gap-3">
      <h2 id="titulo-acompanhamento" className="text-xl font-semibold">
        Aviso pedido
      </h2>
      <div role="status" className="flex flex-col gap-1">
        <p>
          <span className="text-sm font-semibold text-texto-suave">Situação: </span>
          <span className="font-semibold">{ROTULO_DA_SITUACAO[aviso.situacao]}</span>
        </p>
        {ajuda && <p className="text-texto-suave">{ajuda}</p>}
        {aviso.situacao === "na_fila" && aviso.agendadaPara && <p>{saiAs(aviso.agendadaPara)}</p>}
        {aviso.situacao === "falhou" && (
          <p className="font-semibold text-erro">{fraseDaFalha(aviso.motivoDaFalha)}</p>
        )}
      </div>
      <div>
        <LinkBotao href={`/clientes/${clienteId}`} variante="secundario">
          Voltar para o cliente
        </LinkBotao>
      </div>
    </Bloco>
  );
}
