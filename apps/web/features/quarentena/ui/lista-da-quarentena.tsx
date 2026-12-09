"use client";

import { useState } from "react";
import { formatarCnpj } from "@conforma/dominio/cnpj";
import { MOTIVOS_QUARENTENA, type MotivoQuarentena } from "@/shared/contratos/v1-entrada";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData } from "@/shared/lib/formatacao";
import { useEu } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoSelecao } from "@/shared/ui/campo";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Paginacao } from "@/shared/ui/paginacao";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { useDescartar, useLiberar, useQuarentena } from "../hooks/use-quarentena";
import {
  EXPLICACAO_DO_MOTIVO,
  ROTULO_DA_ORIGEM,
  ROTULO_DO_MOTIVO,
  podeLiberar,
} from "../model/motivos";

export function ListaDaQuarentena() {
  const eu = useEu();
  const [motivo, setMotivo] = useState<MotivoQuarentena | undefined>(undefined);
  const [pagina, setPagina] = useState(1);
  const [descartando, setDescartando] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);

  const quarentena = useQuarentena(motivo, pagina);
  const liberar = useLiberar();
  const descartar = useDescartar();
  const ocupado = liberar.isPending || descartar.isPending;
  const podeResolver = eu.data?.papel === "dono" || eu.data?.papel === "analista";
  const erroDaAcao = liberar.isError ? liberar.error : descartar.isError ? descartar.error : null;

  function mudarMotivo(novo: string) {
    setMotivo(novo ? (novo as MotivoQuarentena) : undefined);
    setPagina(1);
    setDescartando(null);
  }

  function aoLiberar(id: string) {
    setResultado(null);
    descartar.reset();
    liberar.mutate(id, {
      onSuccess: (r) =>
        setResultado(r.clienteCriado ? "Nota liberada e cliente cadastrado." : "Nota liberada."),
    });
  }

  function aoDescartar(id: string) {
    setResultado(null);
    liberar.reset();
    descartar.mutate(id, {
      onSuccess: () => {
        setDescartando(null);
        setResultado("Arquivo descartado.");
      },
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <Bloco aria-labelledby="titulo-quarentena" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="titulo-quarentena" className="text-lg font-semibold">
            Arquivos em quarentena
          </h2>
          <p className="text-texto-suave">
            Aqui ficam os arquivos que o Conforma não aceitou sozinho, cada um com o motivo. Você
            libera o que confia ou descarta o que não serve.
          </p>
        </div>

        <div className="max-w-80">
          <CampoSelecao
            rotulo="Motivo"
            value={motivo ?? ""}
            onChange={(e) => mudarMotivo(e.target.value)}
          >
            <option value="">Todos os motivos</option>
            {MOTIVOS_QUARENTENA.map((m) => (
              <option key={m} value={m}>
                {ROTULO_DO_MOTIVO[m]}
              </option>
            ))}
          </CampoSelecao>
        </div>

        {!podeResolver && eu.data && (
          <p className="text-sm text-texto-fraco">
            Com acesso só de leitura você vê a quarentena, mas não libera nem descarta.
          </p>
        )}
        {resultado && <Aviso tom="sucesso">{resultado}</Aviso>}
        {erroDaAcao && <Aviso tom="erro">{mensagemParaPessoa(erroDaAcao)}</Aviso>}
      </Bloco>

      <Bloco aria-label="Lista da quarentena">
        {quarentena.isPending ? (
          <Carregando texto="Carregando a quarentena…" />
        ) : quarentena.isError ? (
          <EstadoErro
            mensagem={mensagemParaPessoa(quarentena.error)}
            aoTentarDeNovo={() => quarentena.refetch()}
          />
        ) : quarentena.data.dados.length === 0 ? (
          motivo ? (
            <EstadoVazio
              titulo="Nenhum arquivo com esse motivo"
              texto="Escolha outro motivo ou veja todos."
              acao={
                <Botao variante="secundario" onClick={() => mudarMotivo("")}>
                  Ver todos os motivos
                </Botao>
              }
            />
          ) : (
            <EstadoVazio
              titulo="A quarentena está vazia"
              texto="Todo arquivo que chegou foi lido sem problema."
            />
          )
        ) : (
          <div
            aria-busy={quarentena.isFetching}
            className={quarentena.isFetching ? "opacity-70" : ""}
          >
            <Tabela legenda="Arquivos em quarentena" larguraMinima={900}>
              <thead>
                <tr>
                  <Th>Arquivo</Th>
                  <Th>Motivo</Th>
                  <Th>Emitente</Th>
                  <Th>Chegou por</Th>
                  {podeResolver && <Th>O que fazer</Th>}
                </tr>
              </thead>
              <tbody>
                {quarentena.data.dados.map((item) => (
                  <tr key={item.id}>
                    <Td>
                      <div className="font-semibold break-all">{item.nomeArquivo}</div>
                      <div className="text-[13px] text-texto-fraco">
                        {formatarData(item.recebidoEm)}
                        {item.chaveMascarada && (
                          <>
                            {" · chave "}
                            <span className="font-mono">{item.chaveMascarada}</span>
                          </>
                        )}
                      </div>
                    </Td>
                    <Td className="max-w-72">
                      <Selo tom={podeLiberar(item.motivo) ? "atencao" : "neutro"}>
                        {ROTULO_DO_MOTIVO[item.motivo]}
                      </Selo>
                      <p className="mt-1 text-sm text-texto-suave">
                        {EXPLICACAO_DO_MOTIVO[item.motivo]}
                      </p>
                    </Td>
                    <Td className="font-mono text-sm">
                      {item.cnpjEmitente ? formatarCnpj(item.cnpjEmitente) : "—"}
                    </Td>
                    <Td>{ROTULO_DA_ORIGEM[item.origem]}</Td>
                    {podeResolver && (
                      <Td>
                        {descartando === item.id ? (
                          <div className="flex flex-col items-start gap-2">
                            <p className="text-sm font-semibold">
                              Descartar este arquivo? Ele não volta.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Botao
                                variante="perigo"
                                carregando={descartar.isPending}
                                disabled={ocupado}
                                onClick={() => aoDescartar(item.id)}
                              >
                                Sim, descartar
                              </Botao>
                              <Botao variante="secundario" onClick={() => setDescartando(null)}>
                                Não
                              </Botao>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {podeLiberar(item.motivo) && (
                              <Botao
                                disabled={ocupado}
                                carregando={liberar.isPending && liberar.variables === item.id}
                                onClick={() => aoLiberar(item.id)}
                              >
                                Liberar
                              </Botao>
                            )}
                            <Botao
                              variante="secundario"
                              disabled={ocupado}
                              onClick={() => setDescartando(item.id)}
                            >
                              Descartar
                            </Botao>
                          </div>
                        )}
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Tabela>
            <Paginacao
              paginacao={quarentena.data.paginacao}
              ocupado={quarentena.isFetching}
              aoMudar={(p) => {
                setPagina(p);
                setDescartando(null);
              }}
            />
          </div>
        )}
      </Bloco>
    </div>
  );
}
