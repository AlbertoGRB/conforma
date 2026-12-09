"use client";

import { formatarCompetencia } from "@conforma/dominio/relatorio";
import { useState } from "react";
import type { Papel } from "@/shared/contratos/v1";
import type { RelatorioResumo, SituacaoDoRelatorio } from "@/shared/contratos/v1-relatorio";
import { formatarDataHora } from "@/shared/lib/formatacao";
import { Botao } from "@/shared/ui/botao";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Paginacao } from "@/shared/ui/paginacao";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { useApagarRelatorio, useBaixarPdf, useRelatorios } from "../hooks/use-relatorios";
import {
  FRASE_DA_FALHA,
  ROTULO_SITUACAO_DO_RELATORIO,
  mensagemDoRelatorio,
} from "../model/mensagens";
import { abrirDownload } from "./abrir-download";

const TOM: Record<SituacaoDoRelatorio, "neutro" | "info" | "sucesso" | "atencao"> = {
  rascunho: "neutro",
  na_fila: "info",
  gerando: "info",
  pronto: "sucesso",
  falhou: "atencao",
};

export function HistoricoDeRelatorios({
  papel,
  aoAbrir,
}: {
  papel: Papel;
  aoAbrir: (id: string) => void;
}) {
  const [pagina, setPagina] = useState(1);
  const [apagando, setApagando] = useState<string | null>(null);
  const lista = useRelatorios(pagina);
  const baixar = useBaixarPdf();
  const apagar = useApagarRelatorio();

  if (lista.isPending) return <Carregando texto="Carregando os relatórios…" />;
  if (lista.isError) {
    return (
      <EstadoErro
        mensagem={mensagemDoRelatorio(lista.error)}
        aoTentarDeNovo={() => lista.refetch()}
      />
    );
  }
  if (lista.data.dados.length === 0) {
    return (
      <EstadoVazio
        titulo="Nenhum relatório ainda"
        texto="Escolha um cliente e uma competência acima para criar o primeiro rascunho."
      />
    );
  }

  function podeApagar(r: RelatorioResumo) {
    if (r.situacao === "na_fila" || r.situacao === "gerando") return false;
    return r.situacao === "rascunho" ? true : papel === "dono";
  }

  return (
    <div aria-busy={lista.isFetching}>
      <Tabela legenda="Relatórios do escritório" larguraMinima={760}>
        <thead>
          <tr>
            <Th>Cliente</Th>
            <Th>Competência</Th>
            <Th>Situação</Th>
            <Th>Criado em</Th>
            <Th>Ações</Th>
          </tr>
        </thead>
        <tbody>
          {lista.data.dados.map((r) => (
            <tr key={r.id}>
              <Td>{r.clienteNome ?? "Cliente com nome ocultado"}</Td>
              <Td>{formatarCompetencia(r.competencia)}</Td>
              <Td>
                <Selo tom={TOM[r.situacao]}>{ROTULO_SITUACAO_DO_RELATORIO[r.situacao]}</Selo>
                {r.situacao === "falhou" && r.motivoFalha && (
                  <div className="mt-1 text-sm text-texto-suave">
                    {FRASE_DA_FALHA[r.motivoFalha]}
                  </div>
                )}
              </Td>
              <Td>{formatarDataHora(r.criadoEm)}</Td>
              <Td>
                <div className="flex flex-wrap gap-1.5">
                  {r.situacao !== "falhou" && (
                    <Botao variante="texto" onClick={() => aoAbrir(r.id)}>
                      Abrir
                    </Botao>
                  )}
                  {r.situacao === "pronto" && (
                    <Botao
                      variante="secundario"
                      carregando={baixar.isPending && baixar.variables === r.id}
                      onClick={() =>
                        baixar.mutate(r.id, { onSuccess: (u) => abrirDownload(u.url) })
                      }
                    >
                      Baixar
                    </Botao>
                  )}
                  {podeApagar(r) &&
                    (apagando === r.id ? (
                      <>
                        <Botao
                          variante="perigo"
                          carregando={apagar.isPending}
                          onClick={() =>
                            apagar.mutate(r.id, { onSettled: () => setApagando(null) })
                          }
                        >
                          Confirmar: apagar
                        </Botao>
                        <Botao variante="texto" onClick={() => setApagando(null)}>
                          Cancelar
                        </Botao>
                      </>
                    ) : (
                      <Botao variante="texto" onClick={() => setApagando(r.id)}>
                        Apagar
                      </Botao>
                    ))}
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </Tabela>
      {(baixar.isError || apagar.isError) && (
        <p role="alert" className="pt-3 font-semibold text-erro">
          {mensagemDoRelatorio(baixar.error ?? apagar.error)}
        </p>
      )}
      <Paginacao paginacao={lista.data.paginacao} ocupado={lista.isFetching} aoMudar={setPagina} />
    </div>
  );
}
