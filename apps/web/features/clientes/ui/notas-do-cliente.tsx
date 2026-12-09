"use client";

import { useState } from "react";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData } from "@/shared/lib/formatacao";
import {
  formatarReais,
  LinkDePonte,
  numeroComPontos,
  PONTES,
  rotuloDoModelo,
  SeloDoResultado,
  useNotas,
} from "@/features/analise";
import { Botao } from "@/shared/ui/botao";
import { CampoMarcacao, CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Paginacao } from "@/shared/ui/paginacao";
import { Tabela, Td, Th } from "@/shared/ui/tabela";

type Filtros = {
  resultado: string;
  modelo: string;
  numero: string;
  soComPendencia: boolean;
};
const SEM_FILTRO: Filtros = { resultado: "", modelo: "", numero: "", soComPendencia: false };

export function NotasDoCliente({
  clienteId,
  competencia,
}: {
  clienteId: string;
  competencia: string;
}) {
  const [filtros, setFiltros] = useState(SEM_FILTRO);
  const [pagina, setPagina] = useState(1);
  const numero = /^\d{1,9}$/.test(filtros.numero) ? filtros.numero : undefined;
  const notas = useNotas({
    clienteId,
    competencia,
    resultado: (filtros.resultado || undefined) as never,
    modelo: (filtros.modelo || undefined) as never,
    numero,
    comPendenciaAberta: filtros.soComPendencia ? "sim" : undefined,
    pagina,
    porPagina: 20,
  });
  const comFiltro = JSON.stringify(filtros) !== JSON.stringify(SEM_FILTRO);
  const mudar = (p: Partial<Filtros>) => {
    setFiltros((f) => ({ ...f, ...p }));
    setPagina(1);
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Filtros das notas" className="flex flex-wrap items-end gap-3">
        <CampoSelecao
          rotulo="Resultado"
          value={filtros.resultado}
          onChange={(e) => mudar({ resultado: e.target.value })}
        >
          <option value="">Todos</option>
          <option value="conforme">Conforme</option>
          <option value="com_pendencia">Com pendência</option>
          <option value="nao_apurado">Para conferir à mão</option>
          <option value="fora_da_reforma">Fora da reforma</option>
          <option value="sem_analise">Aguardando conferência</option>
        </CampoSelecao>
        <CampoSelecao
          rotulo="Modelo"
          value={filtros.modelo}
          onChange={(e) => mudar({ modelo: e.target.value })}
        >
          <option value="">Todos</option>
          <option value="nfe">NF-e</option>
          <option value="nfce">NFC-e</option>
          <option value="nfse">NFS-e</option>
        </CampoSelecao>
        <CampoTexto
          rotulo="Número da nota"
          inputMode="numeric"
          value={filtros.numero}
          onChange={(e) => mudar({ numero: e.target.value.replace(/\D/g, "").slice(0, 9) })}
        />
        <CampoMarcacao
          rotulo="Só com pendência aberta"
          checked={filtros.soComPendencia}
          onChange={(e) => mudar({ soComPendencia: e.target.checked })}
        />
      </div>

      {notas.isPending ? (
        <Carregando texto="Carregando as notas…" />
      ) : notas.isError ? (
        <EstadoErro
          mensagem={mensagemParaPessoa(notas.error)}
          aoTentarDeNovo={() => notas.refetch()}
        />
      ) : notas.data.dados.length === 0 ? (
        <EstadoVazio
          titulo={comFiltro ? "Nenhuma nota com esses filtros" : "Nenhuma nota neste mês"}
          {...(comFiltro ? {} : { texto: "Quando as notas forem importadas, elas aparecem aqui." })}
          {...(comFiltro
            ? {
                acao: (
                  <Botao
                    variante="secundario"
                    onClick={() => {
                      setFiltros(SEM_FILTRO);
                      setPagina(1);
                    }}
                  >
                    Limpar filtros
                  </Botao>
                ),
              }
            : {})}
        />
      ) : (
        <div>
          <Tabela legenda="Notas do cliente" larguraMinima={820}>
            <thead>
              <tr>
                <Th>Nota</Th>
                <Th>Emissão</Th>
                <Th>Valor total</Th>
                <Th>Resultado</Th>
                <Th>Pendências abertas</Th>
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {notas.data.dados.map((n) => (
                <tr key={n.id}>
                  <Td>
                    {rotuloDoModelo(n.modelo)} {numeroComPontos(n.numero)}
                    {n.serie ? ` · série ${n.serie}` : ""}
                  </Td>
                  <Td>{formatarData(n.emitidaEm)}</Td>
                  <Td>{formatarReais(n.valorTotal)}</Td>
                  <Td>
                    <SeloDoResultado
                      resultado={n.resultado}
                      simulado={n.simulado}
                      piorSeveridade={n.piorSeveridade}
                    />
                  </Td>
                  <Td>{n.pendenciasAbertas}</Td>
                  <Td>
                    <LinkDePonte ponte={PONTES.nota} args={[n.id]} variante="texto">
                      Abrir a nota
                    </LinkDePonte>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
          <Paginacao
            paginacao={notas.data.paginacao}
            ocupado={notas.isFetching}
            aoMudar={setPagina}
          />
        </div>
      )}
    </div>
  );
}
