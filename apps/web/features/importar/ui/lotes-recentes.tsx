"use client";

import { useState } from "react";
import type { SituacaoLote } from "@/shared/contratos/v1-entrada";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { ROTULO_DA_ORIGEM } from "@/features/quarentena";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Paginacao } from "@/shared/ui/paginacao";
import { useLotes } from "../hooks/use-lotes";
import { ROTULO_DA_SITUACAO, dataEHora } from "../model/lote";

const TOM_DA_SITUACAO: Record<SituacaoLote, "neutro" | "sucesso" | "atencao" | "info"> = {
  aguardando_envio: "neutro",
  na_fila: "info",
  lendo: "info",
  concluido: "sucesso",
  falhou: "atencao",
};

export function LotesRecentes({ aoAbrir }: { aoAbrir: (id: string) => void }) {
  const [pagina, setPagina] = useState(1);
  const lotes = useLotes(pagina);

  return (
    <Bloco aria-labelledby="titulo-lotes" className="flex flex-col gap-2">
      <h2 id="titulo-lotes" className="text-[17px] font-semibold">
        Lotes recentes
      </h2>
      {lotes.isPending ? (
        <Carregando texto="Carregando os lotes…" />
      ) : lotes.isError ? (
        <EstadoErro
          mensagem={mensagemParaPessoa(lotes.error)}
          aoTentarDeNovo={() => lotes.refetch()}
        />
      ) : lotes.data.dados.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum lote ainda"
          texto="Os lotes que você enviar, e os que chegarem por e-mail ou link, aparecem aqui."
        />
      ) : (
        <div aria-busy={lotes.isFetching} className={lotes.isFetching ? "opacity-70" : ""}>
          <ul>
            {lotes.data.dados.map((l) => {
              const quando = dataEHora(l.criadoEm);
              return (
                <li
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-linha py-3"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="font-semibold">
                      {ROTULO_DA_ORIGEM[l.origem]} · {quando}
                    </span>
                    <span className="text-[13px] text-texto-fraco">
                      {l.recebidos.toLocaleString("pt-BR")}{" "}
                      {l.recebidos === 1 ? "arquivo" : "arquivos"} ·{" "}
                      {l.lidas.toLocaleString("pt-BR")}{" "}
                      {l.lidas === 1 ? "nota lida" : "notas lidas"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Selo tom={TOM_DA_SITUACAO[l.situacao]}>{ROTULO_DA_SITUACAO[l.situacao]}</Selo>
                    <Botao
                      variante="texto"
                      aria-label={`Ver o lote de ${quando}`}
                      onClick={() => aoAbrir(l.id)}
                    >
                      Ver
                    </Botao>
                  </div>
                </li>
              );
            })}
          </ul>
          <Paginacao
            paginacao={lotes.data.paginacao}
            ocupado={lotes.isFetching}
            aoMudar={setPagina}
          />
        </div>
      )}
    </Bloco>
  );
}
