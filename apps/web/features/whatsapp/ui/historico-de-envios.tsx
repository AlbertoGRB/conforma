"use client";

import { useState } from "react";
import {
  CANAIS_MENSAGEM,
  SITUACOES_MENSAGEM,
  TIPOS_MENSAGEM,
  type CanalMensagem,
  type SituacaoMensagem,
  type TipoMensagem,
} from "@/shared/contratos/v1-whatsapp";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarDataHora } from "@/shared/lib/formatacao";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoSelecao } from "@/shared/ui/campo";
import { Carregando, EstadoErro, EstadoVazio, SemPermissao } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Paginacao } from "@/shared/ui/paginacao";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { useMensagens } from "../hooks/use-whatsapp";
import {
  ROTULO_DA_SITUACAO_DA_MENSAGEM,
  ROTULO_DO_CANAL,
  ROTULO_DO_TIPO,
  temFiltro,
  TOM_DA_SITUACAO_DA_MENSAGEM,
  type FiltrosDoHistorico,
} from "../model/whatsapp";

export function HistoricoDeEnvios() {
  const [filtros, setFiltros] = useState<FiltrosDoHistorico>({ pagina: 1 });
  const mensagens = useMensagens(filtros);

  // Mudou o filtro, volta para a primeira página.
  const filtrar = (novos: Partial<FiltrosDoHistorico>) =>
    setFiltros({ ...filtros, ...novos, pagina: 1 });

  if (
    mensagens.isError &&
    mensagens.error instanceof ErroDeApi &&
    mensagens.error.codigo === "SEM_PERMISSAO"
  ) {
    return <SemPermissao />;
  }

  return (
    <Bloco aria-labelledby="titulo-historico" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-historico" className="text-lg font-semibold">
          Histórico de envios
        </h2>
        <p className="text-texto-suave">
          Tudo o que o Conforma enviou por WhatsApp e por e-mail. O destino aparece sempre
          mascarado, e o texto das mensagens fica guardado por 90 dias.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <CampoSelecao
          rotulo="Canal"
          value={filtros.canal ?? ""}
          onChange={(e) =>
            filtrar({ canal: (e.target.value || undefined) as CanalMensagem | undefined })
          }
        >
          <option value="">Todos</option>
          {CANAIS_MENSAGEM.map((c) => (
            <option key={c} value={c}>
              {ROTULO_DO_CANAL[c]}
            </option>
          ))}
        </CampoSelecao>
        <CampoSelecao
          rotulo="Situação"
          value={filtros.situacao ?? ""}
          onChange={(e) =>
            filtrar({ situacao: (e.target.value || undefined) as SituacaoMensagem | undefined })
          }
        >
          <option value="">Todas</option>
          {SITUACOES_MENSAGEM.map((s) => (
            <option key={s} value={s}>
              {ROTULO_DA_SITUACAO_DA_MENSAGEM[s]}
            </option>
          ))}
        </CampoSelecao>
        <CampoSelecao
          rotulo="Tipo"
          value={filtros.tipo ?? ""}
          onChange={(e) =>
            filtrar({ tipo: (e.target.value || undefined) as TipoMensagem | undefined })
          }
        >
          <option value="">Todos</option>
          {TIPOS_MENSAGEM.map((t) => (
            <option key={t} value={t}>
              {ROTULO_DO_TIPO[t]}
            </option>
          ))}
        </CampoSelecao>
      </div>

      {mensagens.isPending ? (
        <Carregando texto="Carregando os envios…" />
      ) : mensagens.isError ? (
        <EstadoErro
          mensagem={mensagemParaPessoa(mensagens.error)}
          aoTentarDeNovo={() => mensagens.refetch()}
        />
      ) : mensagens.data.dados.length === 0 ? (
        temFiltro(filtros) ? (
          <EstadoVazio
            titulo="Nenhum envio com estes filtros"
            acao={
              <Botao variante="secundario" onClick={() => setFiltros({ pagina: 1 })}>
                Limpar os filtros
              </Botao>
            }
          />
        ) : (
          <EstadoVazio
            titulo="Nenhum envio ainda"
            texto="Os avisos, os resumos e os testes aparecem aqui assim que saírem."
          />
        )
      ) : (
        <>
          <Tabela legenda="Envios do escritório" larguraMinima={760}>
            <thead>
              <tr>
                <Th>Quando</Th>
                <Th>Tipo</Th>
                <Th>Destino</Th>
                <Th>Canal</Th>
                <Th>Situação</Th>
              </tr>
            </thead>
            <tbody>
              {mensagens.data.dados.map((m) => (
                <tr key={m.id}>
                  <Td>{formatarDataHora(m.enviadaEm ?? m.criadaEm)}</Td>
                  <Td>{ROTULO_DO_TIPO[m.tipo]}</Td>
                  <Td>{m.destinoMascarado}</Td>
                  <Td>{m.canal ? ROTULO_DO_CANAL[m.canal] : "Ainda sem canal"}</Td>
                  <Td>
                    <Selo tom={TOM_DA_SITUACAO_DA_MENSAGEM[m.situacao]}>
                      {ROTULO_DA_SITUACAO_DA_MENSAGEM[m.situacao]}
                    </Selo>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
          <Paginacao
            paginacao={mensagens.data.paginacao}
            aoMudar={(pagina) => setFiltros({ ...filtros, pagina })}
            ocupado={mensagens.isFetching}
          />
        </>
      )}
    </Bloco>
  );
}
