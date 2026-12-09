"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useEu } from "@/features/sessao";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Bloco, CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro, SemPermissao } from "@/shared/ui/estados";
import { parametrosDaUrl } from "../model/parametros";
import { FormularioDoRelatorio } from "./formulario-do-relatorio";
import { HistoricoDeRelatorios } from "./historico-de-relatorios";
import { RascunhoAberto } from "./rascunho-aberto";

/**
 * Tela Relatórios. Só dono e analista entram; quem é `leitura` vê o aviso de acesso e nenhuma
 * consulta de relatório é feita (a API também devolve 403).
 */
export function PaginaDeRelatorios({ hoje, intervaloMs }: { hoje?: Date; intervaloMs?: number }) {
  const parametros = useSearchParams();
  const inicial = useMemo(
    () => parametrosDaUrl(new URLSearchParams(parametros.toString())),
    [parametros],
  );
  const eu = useEu();
  const [aberto, setAberto] = useState<{ id: string; jaExistia: boolean } | null>(null);

  const cabecalho = (
    <CabecalhoDePagina
      titulo="Relatórios"
      descricao="Gere o relatório de conformidade de um cliente em PDF. O escritório baixa o arquivo e o envia ao cliente."
    />
  );

  if (eu.isPending) return <Carregando texto="Carregando…" />;
  if (eu.isError) {
    return (
      <EstadoErro mensagem={mensagemParaPessoa(eu.error)} aoTentarDeNovo={() => eu.refetch()} />
    );
  }
  const papel = eu.data.papel;
  if (papel !== "dono" && papel !== "analista") {
    return (
      <>
        {cabecalho}
        <SemPermissao texto="Relatórios são de dono e analista. Peça a quem é dono do escritório para mudar o seu acesso." />
      </>
    );
  }

  return (
    <>
      {cabecalho}

      <Bloco aria-label="Novo relatório">
        <h2 className="mb-4 text-lg font-semibold">Novo relatório</h2>
        <FormularioDoRelatorio
          inicial={inicial}
          hoje={hoje ?? new Date()}
          aoAbrir={(id, jaExistia) => setAberto({ id, jaExistia })}
        />
      </Bloco>

      {aberto && (
        <section aria-label="Relatório aberto" className="flex flex-col gap-4">
          {aberto.jaExistia && (
            <Aviso tom="info">
              Já havia um rascunho deste cliente, nesta competência e linguagem. Abrimos o que
              existia.
            </Aviso>
          )}
          <RascunhoAberto
            id={aberto.id}
            intervaloMs={intervaloMs}
            aoFechar={() => setAberto(null)}
          />
        </section>
      )}

      <Bloco aria-label="Histórico de relatórios">
        <h2 className="mb-4 text-lg font-semibold">Histórico</h2>
        <HistoricoDeRelatorios
          papel={papel}
          aoAbrir={(id) => setAberto({ id, jaExistia: false })}
        />
      </Bloco>
    </>
  );
}
