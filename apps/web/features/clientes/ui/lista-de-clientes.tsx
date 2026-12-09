"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { formatarCnpj } from "@conforma/dominio/cnpj";
import { ENQUADRAMENTOS, SITUACOES_CLIENTE, type Enquadramento } from "@/shared/contratos/v1";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import {
  ROTULO_CURTO_ENQUADRAMENTO,
  ROTULO_ENQUADRAMENTO,
  ROTULO_SITUACAO,
} from "@/shared/lib/rotulos";
import {
  competenciaPadrao,
  formatarConformidade,
  ROTULO_DO_GRUPO,
  SeletorDePeriodo,
  SeloDoFechamento,
  SeloDeSeveridade,
  useCarteiraCompleta,
} from "@/features/analise";
import { useEquipe } from "@/features/equipe";
import { useEu } from "@/features/sessao";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { Aviso } from "@/shared/ui/aviso";
import { Bloco, CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Paginacao } from "@/shared/ui/paginacao";
import { SeloComIcone } from "@/shared/ui/selo-de-severidade";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import {
  carteiraDaUrl,
  carteiraParaUrl,
  filtrarCarteira,
  GRUPOS_DOS_CHIPS,
  ORDENS,
  POR_PAGINA_DA_LISTA,
  ROTULO_DA_ORDEM,
  temFiltroNaCarteira,
  type FiltrosDaCarteira,
  type Ordem,
} from "../model/carteira";

const TOM_DA_SITUACAO = { ativo: "sucesso", pausado: "atencao", arquivado: "neutro" } as const;

export function ListaDeClientes({ agora }: { agora?: Date } = {}) {
  const roteador = useRouter();
  const caminho = usePathname();
  const parametros = useSearchParams();
  const hoje = useMemo(() => agora ?? new Date(), [agora]);
  const padrao = useMemo(() => competenciaPadrao(hoje), [hoje]);
  const filtros = useMemo(
    () => carteiraDaUrl(new URLSearchParams(parametros.toString()), padrao),
    [parametros, padrao],
  );
  // A busca por nome ou CNPJ fica só aqui, em memória: razão social de MEI é nome de pessoa.
  const [busca, setBusca] = useState("");

  const eu = useEu();
  const equipe = useEquipe();
  const carteira = useCarteiraCompleta(filtros.competencia);
  const podeCadastrar = eu.data?.papel === "dono" || eu.data?.papel === "analista";

  function aplicar(novos: Partial<FiltrosDaCarteira>) {
    const proximos = { ...filtros, pagina: 1, ...novos };
    const consulta = carteiraParaUrl(proximos, padrao);
    roteador.replace(consulta ? `${caminho}?${consulta}` : caminho, { scroll: false });
  }

  const { linhas, contagens } = useMemo(
    () => filtrarCarteira(carteira.clientes, filtros, busca),
    [carteira.clientes, filtros, busca],
  );
  const total = linhas.length;
  const totalDePaginas = Math.max(1, Math.ceil(total / POR_PAGINA_DA_LISTA));
  const pagina = Math.min(filtros.pagina, totalDePaginas);
  const visiveis = linhas.slice((pagina - 1) * POR_PAGINA_DA_LISTA, pagina * POR_PAGINA_DA_LISTA);

  return (
    <>
      <CabecalhoDePagina
        titulo="Clientes"
        descricao="As empresas que o escritório atende e como cada uma está no mês."
        acoes={podeCadastrar && <LinkBotao href="/clientes/novo">Adicionar cliente</LinkBotao>}
      />

      <Bloco aria-label="Filtros" className="flex flex-wrap items-end gap-3">
        <SeletorDePeriodo
          valor={filtros.competencia}
          aoMudar={(c) => aplicar({ competencia: c })}
        />
        <SeloDoFechamento
          competencia={filtros.competencia}
          aoMudar={(c) => aplicar({ competencia: c })}
          agora={hoje}
        />
        <div className="min-w-60 flex-1">
          <CampoTexto
            rotulo="Buscar"
            type="search"
            placeholder="Nome ou CNPJ"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              if (filtros.pagina > 1) aplicar({ pagina: 1 });
            }}
            autoComplete="off"
          />
        </div>
        <CampoSelecao
          rotulo="Enquadramento"
          value={filtros.enquadramento ?? ""}
          onChange={(e) =>
            aplicar({ enquadramento: (e.target.value || undefined) as Enquadramento | undefined })
          }
        >
          <option value="">Todos</option>
          {ENQUADRAMENTOS.map((e) => (
            <option key={e} value={e}>
              {ROTULO_ENQUADRAMENTO[e]}
            </option>
          ))}
        </CampoSelecao>
        <CampoSelecao
          rotulo="Responsável"
          value={filtros.responsavel ?? ""}
          onChange={(e) => aplicar({ responsavel: e.target.value || undefined })}
        >
          <option value="">Todos</option>
          {equipe.data?.membros.map((m) => (
            <option key={m.usuarioId} value={m.usuarioId}>
              {m.nome}
            </option>
          ))}
        </CampoSelecao>
        <CampoSelecao
          rotulo="Cadastro"
          value={filtros.situacao ?? ""}
          onChange={(e) =>
            aplicar({ situacao: (e.target.value || undefined) as FiltrosDaCarteira["situacao"] })
          }
        >
          <option value="">Todos</option>
          {SITUACOES_CLIENTE.map((s) => (
            <option key={s} value={s}>
              {ROTULO_SITUACAO[s]}
            </option>
          ))}
        </CampoSelecao>
        <CampoSelecao
          rotulo="Ordem"
          value={filtros.ordem}
          onChange={(e) => aplicar({ ordem: e.target.value as Ordem })}
        >
          {ORDENS.map((o) => (
            <option key={o} value={o}>
              {ROTULO_DA_ORDEM[o]}
            </option>
          ))}
        </CampoSelecao>
        <div
          role="group"
          aria-label="Situação no mês"
          className="flex basis-full flex-wrap gap-1.5"
        >
          {GRUPOS_DOS_CHIPS.map(({ grupo, rotulo }) => {
            const ativo = filtros.grupo === grupo;
            return (
              <button
                key={grupo}
                type="button"
                aria-pressed={ativo}
                onClick={() => aplicar({ grupo })}
                className={`min-h-11 cursor-pointer rounded-full border px-4 font-semibold ${
                  ativo
                    ? "border-primaria bg-primaria text-white"
                    : "border-borda-campo bg-superficie text-texto"
                }`}
              >
                {rotulo} ({contagens[grupo]})
              </button>
            );
          })}
        </div>
      </Bloco>

      <Bloco aria-label="Lista de clientes">
        {carteira.truncada && (
          <div className="mb-4">
            <Aviso tom="atencao">Mostrando os {carteira.teto} primeiros clientes.</Aviso>
          </div>
        )}
        {carteira.isPending ? (
          <Carregando texto="Carregando os clientes…" />
        ) : carteira.isError ? (
          <EstadoErro
            mensagem={mensagemParaPessoa(carteira.error)}
            aoTentarDeNovo={() => carteira.refetch()}
          />
        ) : total === 0 ? (
          temFiltroNaCarteira(filtros, busca) ? (
            <EstadoVazio
              titulo="Nenhum cliente com esses filtros"
              texto="Tente outro nome ou CNPJ, ou tire algum filtro."
              acao={
                <Botao
                  variante="secundario"
                  onClick={() => {
                    setBusca("");
                    roteador.replace(caminho);
                  }}
                >
                  Limpar filtros
                </Botao>
              }
            />
          ) : (
            <EstadoVazio
              titulo="Nenhum cliente cadastrado ainda"
              texto="Digite o CNPJ de um cliente e o Conforma preenche o cadastro sozinho."
              acao={
                podeCadastrar && (
                  <LinkBotao href="/clientes/novo">Adicionar o primeiro cliente</LinkBotao>
                )
              }
            />
          )
        ) : (
          <div aria-busy={carteira.isFetching}>
            <Tabela legenda="Clientes do escritório" larguraMinima={980}>
              <thead>
                <tr>
                  <Th>Cliente</Th>
                  <Th>Enquadramento</Th>
                  <Th>Notas conferidas</Th>
                  <Th>Conformidade</Th>
                  <Th>Pendências</Th>
                  <Th>Responsável</Th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(({ cliente: c, resumo, grupo }) => {
                  const p = resumo?.placar;
                  const comNotas = grupo !== "sem_dados" && grupo !== "sem_notas";
                  return (
                    <tr key={c.id}>
                      <Td>
                        <Link href={`/clientes/${c.id}`} className="font-semibold text-texto">
                          {c.razaoSocial}
                        </Link>
                        <div className="font-mono text-[13px] text-texto-fraco">
                          {formatarCnpj(c.cnpj)}
                          {c.nomeFantasia && <span className="font-sans"> · {c.nomeFantasia}</span>}
                        </div>
                        {c.situacao !== "ativo" && (
                          <Selo tom={TOM_DA_SITUACAO[c.situacao]}>
                            {ROTULO_SITUACAO[c.situacao]}
                          </Selo>
                        )}
                      </Td>
                      <Td>
                        {c.enquadramento
                          ? ROTULO_CURTO_ENQUADRAMENTO[c.enquadramento]
                          : "Não informado"}
                      </Td>
                      <Td>{p ? p.notasConferidas : "—"}</Td>
                      <Td>
                        {!comNotas ? (
                          <SeloComIcone
                            tom="neutro"
                            icone={grupo === "sem_dados" ? "traco" : "relogio"}
                          >
                            {ROTULO_DO_GRUPO[grupo]}
                          </SeloComIcone>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <span className="font-semibold tabular-nums">
                              {formatarConformidade(p!.conformidadeBp)}
                            </span>
                            {grupo === "para_conferir" && (
                              <SeloComIcone tom="neutro" icone="mao">
                                Para conferir à mão
                              </SeloComIcone>
                            )}
                            {grupo === "conforme" && (
                              <SeloComIcone tom="sucesso" icone="certo">
                                Conforme
                              </SeloComIcone>
                            )}
                          </div>
                        )}
                      </Td>
                      <Td>
                        {p && comNotas ? (
                          <span className="flex flex-wrap gap-1">
                            {p.porSeveridade.bloqueia.abertas > 0 && (
                              <SeloDeSeveridade
                                severidade="bloqueia"
                                texto={`${p.porSeveridade.bloqueia.abertas} bloqueia`}
                              />
                            )}
                            {p.porSeveridade.corrigir.abertas > 0 && (
                              <SeloDeSeveridade
                                severidade="corrigir"
                                texto={`${p.porSeveridade.corrigir.abertas} corrigir`}
                              />
                            )}
                            {p.porSeveridade.revisar.abertas > 0 && (
                              <SeloDeSeveridade
                                severidade="revisar"
                                texto={`${p.porSeveridade.revisar.abertas} revisar`}
                              />
                            )}
                            {p.abertas === 0 && (
                              <span className="text-texto-suave">Nenhuma aberta</span>
                            )}
                          </span>
                        ) : (
                          "—"
                        )}
                      </Td>
                      <Td>{c.responsavel?.nome ?? "Sem responsável"}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Tabela>
            <Paginacao
              paginacao={{
                total,
                pagina,
                porPagina: POR_PAGINA_DA_LISTA,
                totalDePaginas,
                temMais: pagina < totalDePaginas,
              }}
              aoMudar={(p) => aplicar({ pagina: p })}
            />
          </div>
        )}
      </Bloco>
    </>
  );
}
