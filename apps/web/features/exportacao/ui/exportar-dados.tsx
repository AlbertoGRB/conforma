"use client";

import { DIAS_DO_ARQUIVO } from "@/shared/contratos/v1-exportacao";
import { formatarDataHora } from "@/shared/lib/formatacao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { useBaixarExportacao, useExportacoes, usePedirExportacao } from "../hooks/use-exportacoes";
import {
  FRASE_DA_FALHA_DA_EXPORTACAO,
  ROTULO_DA_SITUACAO_DA_EXPORTACAO,
  TOM_DA_SITUACAO_DA_EXPORTACAO,
  formatarTamanho,
  mensagemDaExportacao,
} from "../model/exportacao";
import { abrirDownload } from "./abrir-download";

/** Seção de Configurações, só para o dono: quem decide mostrar é a tela que a usa. */
export function ExportarDados({ intervaloMs }: { intervaloMs?: number }) {
  const lista = useExportacoes(intervaloMs);
  const pedir = usePedirExportacao();
  const baixar = useBaixarExportacao();

  const emAndamento =
    lista.data?.some((e) => e.situacao === "na_fila" || e.situacao === "gerando") ?? false;

  return (
    <Bloco
      id="exportar-dados"
      aria-labelledby="titulo-exportar-dados"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-2">
        <h2 id="titulo-exportar-dados" className="text-lg font-semibold">
          Exportar dados do escritório
        </h2>
        <p className="text-texto-suave">
          Gera um arquivo ZIP com planilhas (CSV) dos clientes, das notas, das pendências e dos
          avisos, para levar os seus dados. O arquivo não traz CPF, XML nem o texto das mensagens.
          Fica disponível por {DIAS_DO_ARQUIVO} dias e você pode pedir até 3 por dia. Vale também
          com a conta em só leitura ou cancelada, antes do apagamento dos dados.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Botao carregando={pedir.isPending} disabled={emAndamento} onClick={() => pedir.mutate()}>
          Pedir exportação
        </Botao>
        {emAndamento && (
          <span role="status" className="text-texto-suave">
            Gerando o arquivo. Esta lista se atualiza sozinha.
          </span>
        )}
      </div>

      {pedir.isError && <Aviso tom="erro">{mensagemDaExportacao(pedir.error)}</Aviso>}

      {lista.isPending && <Carregando texto="Carregando as exportações…" />}
      {lista.isError && (
        <EstadoErro
          mensagem={mensagemDaExportacao(lista.error)}
          aoTentarDeNovo={() => lista.refetch()}
        />
      )}
      {lista.isSuccess && lista.data.length === 0 && (
        <p className="text-texto-suave">Nenhuma exportação pedida ainda.</p>
      )}
      {lista.isSuccess && lista.data.length > 0 && (
        <Tabela legenda="Últimas exportações do escritório" larguraMinima={640}>
          <thead>
            <tr>
              <Th>Pedida em</Th>
              <Th>Situação</Th>
              <Th>Tamanho</Th>
              <Th>Disponível até</Th>
              <Th>Ações</Th>
            </tr>
          </thead>
          <tbody>
            {lista.data.map((e) => (
              <tr key={e.id}>
                <Td>{formatarDataHora(e.criadoEm)}</Td>
                <Td>
                  <Selo tom={TOM_DA_SITUACAO_DA_EXPORTACAO[e.situacao]}>
                    {ROTULO_DA_SITUACAO_DA_EXPORTACAO[e.situacao]}
                  </Selo>
                  {e.situacao === "falhou" && e.motivoFalha && (
                    <div className="mt-1 text-sm text-texto-suave">
                      {FRASE_DA_FALHA_DA_EXPORTACAO[e.motivoFalha]}
                    </div>
                  )}
                </Td>
                <Td>{formatarTamanho(e.tamanhoBytes)}</Td>
                <Td>{e.venceEm ? formatarDataHora(e.venceEm) : ""}</Td>
                <Td>
                  {e.situacao === "pronta" && (
                    <Botao
                      variante="secundario"
                      carregando={baixar.isPending && baixar.variables === e.id}
                      onClick={() =>
                        baixar.mutate(e.id, { onSuccess: (arquivo) => abrirDownload(arquivo.url) })
                      }
                    >
                      Baixar
                    </Botao>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
      {baixar.isError && (
        <p role="alert" className="font-semibold text-erro">
          {mensagemDaExportacao(baixar.error)}
        </p>
      )}
    </Bloco>
  );
}
