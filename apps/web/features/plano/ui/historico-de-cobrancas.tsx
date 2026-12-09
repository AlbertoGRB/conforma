"use client";

import { useState } from "react";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData, formatarMoeda } from "@/shared/lib/formatacao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Paginacao } from "@/shared/ui/paginacao";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { useCobrancas } from "../hooks/use-plano";
import { linkSeguro, ROTULO_DA_COBRANCA, rotuloDaForma, TOM_DA_COBRANCA } from "../model/plano";

export function HistoricoDeCobrancas({ souDono }: { souDono: boolean }) {
  const [pagina, setPagina] = useState(1);
  const cobrancas = useCobrancas(pagina, souDono);

  return (
    <Bloco aria-labelledby="titulo-faturas" className="flex flex-col gap-3">
      <h2 id="titulo-faturas" className="text-lg font-semibold">
        Faturas
      </h2>

      {!souDono ? (
        <p className="text-texto-suave">Só quem é dono do escritório vê as faturas.</p>
      ) : cobrancas.isPending ? (
        <Carregando texto="Carregando as faturas…" />
      ) : cobrancas.isError ? (
        <EstadoErro
          mensagem={mensagemParaPessoa(cobrancas.error)}
          aoTentarDeNovo={() => cobrancas.refetch()}
        />
      ) : cobrancas.data.dados.length === 0 ? (
        <EstadoVazio
          titulo="Ainda não há faturas"
          texto="Elas aparecem aqui assim que você assinar um plano."
        />
      ) : (
        <>
          <Tabela legenda="Faturas do escritório" larguraMinima={560}>
            <thead>
              <tr>
                <Th>Vencimento</Th>
                <Th>Valor</Th>
                <Th>Situação</Th>
                <Th>Forma</Th>
                <Th>Fatura</Th>
              </tr>
            </thead>
            <tbody>
              {cobrancas.data.dados.map((cobranca) => {
                const link = linkSeguro(cobranca.linkFatura);
                const aberta = cobranca.situacao === "pendente" || cobranca.situacao === "vencida";
                return (
                  <tr key={cobranca.id}>
                    <Td>{formatarData(cobranca.vencimento)}</Td>
                    <Td>{formatarMoeda(cobranca.valorCentavos / 100)}</Td>
                    <Td>
                      <Selo tom={TOM_DA_COBRANCA[cobranca.situacao]}>
                        {ROTULO_DA_COBRANCA[cobranca.situacao]}
                      </Selo>
                    </Td>
                    <Td>{rotuloDaForma(cobranca.forma)}</Td>
                    <Td>
                      {link ? (
                        <a href={link} target="_blank" rel="noopener noreferrer">
                          {aberta ? "Pagar" : "Ver fatura"}
                          <span className="sr-only">
                            {" "}
                            de {formatarData(cobranca.vencimento)}, abre em outra aba
                          </span>
                        </a>
                      ) : (
                        "Sem link"
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Tabela>
          <Paginacao
            paginacao={cobrancas.data.paginacao}
            aoMudar={setPagina}
            ocupado={cobrancas.isFetching}
          />
        </>
      )}
    </Bloco>
  );
}
