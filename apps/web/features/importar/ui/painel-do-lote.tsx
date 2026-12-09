"use client";

import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { useLote } from "../hooks/use-lotes";
import { ROTULO_DA_SITUACAO } from "../model/lote";
import { ResumoDoLote } from "./resumo-do-lote";

/** Acompanha um lote até concluir ou falhar e mostra o resumo. */
export function PainelDoLote({ id, aoEnviarOutro }: { id: string; aoEnviarOutro: () => void }) {
  const lote = useLote(id);

  if (lote.isPending) return <Carregando texto="Buscando o lote…" />;
  if (lote.isError) {
    return (
      <EstadoErro mensagem={mensagemParaPessoa(lote.error)} aoTentarDeNovo={() => lote.refetch()} />
    );
  }

  const l = lote.data;
  if (l.situacao === "concluido") return <ResumoDoLote lote={l} aoEnviarOutro={aoEnviarOutro} />;

  if (l.situacao === "falhou") {
    return (
      <div className="flex flex-col gap-4">
        <Aviso tom="erro" titulo="Não conseguimos ler este lote">
          {l.erro ?? "Algo deu errado na leitura. Envie os arquivos de novo."}
        </Aviso>
        <div>
          <Botao variante="secundario" onClick={aoEnviarOutro}>
            Enviar outro lote
          </Botao>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{ROTULO_DA_SITUACAO[l.situacao]}</h2>
      <Carregando texto={`${ROTULO_DA_SITUACAO[l.situacao]}… isto pode levar alguns minutos.`} />
      <p className="text-sm text-texto-fraco">
        Pode sair desta tela. O lote continua e fica em Lotes recentes.
      </p>
    </div>
  );
}
