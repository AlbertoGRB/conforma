"use client";

import { ListaDeCausas } from "@/features/pendencias";
import { textoDoErroDaAnalise, useCausas } from "@/features/analise";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";

/** A mesma lista da tela Pendências, já filtrada pelo cliente. */
export function CausasDoCliente({ clienteId }: { clienteId: string }) {
  const causas = useCausas({
    clienteId,
    situacao: "aberta",
    ordem: "severidade",
    pagina: 1,
    porPagina: 20,
  });
  if (causas.isPending) return <Carregando texto="Carregando as pendências…" />;
  if (causas.isError)
    return (
      <EstadoErro
        mensagem={textoDoErroDaAnalise(causas.error)}
        aoTentarDeNovo={() => causas.refetch()}
      />
    );
  if (causas.data.dados.length === 0)
    return <EstadoVazio titulo="Nenhuma pendência aberta deste cliente" />;
  return <ListaDeCausas causas={causas.data.dados} rotulo="Causas abertas" modo="aberta" />;
}
