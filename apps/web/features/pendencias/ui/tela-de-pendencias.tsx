"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { NotaFaltando } from "@/shared/contratos/v1-analise";
import { formatarData, formatarDataHora } from "@/shared/lib/formatacao";
import {
  LinkDePonte,
  numeroComPontos,
  PONTES,
  rotuloDoModelo,
  SeloDeSeveridade,
  SeloDoResultado,
  textoDoErroDaAnalise,
  textoDoFaltando,
  useAcessoDeEscrita,
  useCatalogo,
  useCausas,
  useFaltando,
  useIgnorarFaltando,
  useNotas,
  useResumo,
  formatarReais,
  SeletorDePeriodo,
  TEXTO_DE_LEITURA,
} from "@/features/analise";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { Bloco, CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { CampoMarcacao, CampoSelecao } from "@/shared/ui/campo";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { NavegacaoEmAbas } from "@/shared/ui/navegacao-em-abas";
import { Paginacao } from "@/shared/ui/paginacao";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import {
  ABAS,
  filtrosDaUrl,
  filtrosDeCausas,
  filtrosParaUrl,
  ROTULO_DA_ABA,
  ROTULO_DA_ORDEM,
  ROTULO_DO_MOTIVO_DE_FALTANDO,
  type FiltrosDaTela,
  type Ordem,
} from "../model/filtros";
import { DialogoDeIgnorar } from "./dialogo-de-ignorar";
import { JanelaDeAtalhos } from "./janela-de-atalhos";
import { ListaDeCausas } from "./lista-de-causas";

const SEVERIDADES_DOS_CHIPS = [
  { valor: undefined, rotulo: "Todas" },
  { valor: "bloqueia", rotulo: "Bloqueia" },
  { valor: "corrigir", rotulo: "Corrigir" },
  { valor: "revisar", rotulo: "Revisar" },
] as const;

export function TelaDePendencias({ agora }: { agora?: Date }) {
  const roteador = useRouter();
  const caminho = usePathname();
  const parametros = useSearchParams();
  const filtros = useMemo(
    () => filtrosDaUrl(new URLSearchParams(parametros.toString())),
    [parametros],
  );
  const acesso = useAcessoDeEscrita();
  const [atalhos, setAtalhos] = useState(false);

  // "?" abre a janela de atalhos, mas só fora de campo.
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      const alvo = e.target as HTMLElement | null;
      if (!alvo || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName) || alvo.isContentEditable)
        return;
      if (e.key === "?") setAtalhos(true);
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, []);

  function aplicar(novos: Partial<FiltrosDaTela>) {
    const consulta = filtrosParaUrl({ ...filtros, pagina: 1, ...novos });
    roteador.replace(consulta ? `${caminho}?${consulta}` : caminho, { scroll: false });
  }

  const resumo = useResumo({
    ...(filtros.competencia ? { competencia: filtros.competencia } : {}),
    ...(filtros.responsavel ? { responsavelId: filtros.responsavel } : {}),
  });
  const abas = ABAS.map((a) => ({
    href: a === "abertas" ? caminho : `${caminho}?aba=${a}`,
    rotulo: ROTULO_DA_ABA[a],
  }));
  const hrefAtual = filtros.aba === "abertas" ? caminho : `${caminho}?aba=${filtros.aba}`;
  const hora = resumo.dataUpdatedAt
    ? formatarDataHora(new Date(resumo.dataUpdatedAt).toISOString()).slice(-5)
    : null;
  void agora;

  return (
    <>
      <CabecalhoDePagina
        titulo="Pendências"
        descricao={hora ? `Atualizado às ${hora}` : undefined}
        acoes={
          <Botao
            variante="secundario"
            onClick={() => document.dispatchEvent(new Event("conforma:buscar"))}
          >
            Buscar <kbd className="text-xs">Ctrl K</kbd>
          </Botao>
        }
      />
      <NavegacaoEmAbas rotulo="Seções das pendências" itens={abas} atual={hrefAtual} />

      {filtros.aba === "abertas" && (
        <CausasAbertas filtros={filtros} aplicar={aplicar} resumo={resumo} />
      )}
      {(filtros.aba === "resolvidas" || filtros.aba === "ignoradas") && (
        <CausasBaixadas filtros={filtros} aplicar={aplicar} />
      )}
      {filtros.aba === "a-conferir" && <ParaConferir filtros={filtros} aplicar={aplicar} />}
      {filtros.aba === "faltando" && (
        <NotasFaltando
          filtros={filtros}
          aplicar={aplicar}
          podeEscrever={acesso.podeEscrever}
          desabilitado={acesso.contaSuspensa}
        />
      )}
      <JanelaDeAtalhos
        aberto={atalhos}
        aoFechar={() => setAtalhos(false)}
        podeEscrever={acesso.podeEscrever && !acesso.contaSuspensa}
      />
    </>
  );
}

type Comum = { filtros: FiltrosDaTela; aplicar: (n: Partial<FiltrosDaTela>) => void };

function Filtros({ filtros, aplicar, resumo }: Comum & { resumo: ReturnType<typeof useResumo> }) {
  const catalogo = useCatalogo();
  const bruto = resumo.data?.geral.porSeveridade;
  return (
    <Bloco aria-label="Filtros das causas" className="flex flex-wrap items-end gap-3">
      <div role="group" aria-label="Gravidade" className="flex basis-full flex-wrap gap-1.5">
        {SEVERIDADES_DOS_CHIPS.map((s) => {
          const ativo = filtros.severidade === s.valor;
          const n = s.valor ? bruto?.[s.valor].abertas : undefined;
          return (
            <button
              key={s.rotulo}
              type="button"
              aria-pressed={ativo}
              onClick={() => aplicar({ severidade: s.valor })}
              className={`min-h-11 cursor-pointer rounded-full border px-4 font-semibold ${
                ativo
                  ? "border-primaria bg-primaria text-white"
                  : "border-borda-campo bg-superficie text-texto"
              }`}
            >
              {s.rotulo}
              {n !== undefined ? ` (${n})` : ""}
            </button>
          );
        })}
      </div>
      <CampoMarcacao
        rotulo="Só as minhas"
        checked={filtros.responsavel === "eu"}
        onChange={(e) => aplicar({ responsavel: e.target.checked ? "eu" : undefined })}
      />
      <CampoSelecao
        rotulo="Tipo de pendência"
        value={filtros.codigo ?? ""}
        onChange={(e) =>
          aplicar({ codigo: (e.target.value || undefined) as FiltrosDaTela["codigo"] })
        }
      >
        <option value="">Todos</option>
        {catalogo.data?.pendencias.map((p) => (
          <option key={p.codigo} value={p.codigo}>
            {p.titulo}
          </option>
        ))}
      </CampoSelecao>
      <SeletorDePeriodo
        valor={filtros.competencia ?? ""}
        aoMudar={(c) => aplicar({ competencia: c || undefined })}
        comTodos
      />
      <CampoSelecao
        rotulo="Simuladas"
        value={filtros.simulado ?? ""}
        onChange={(e) =>
          aplicar({ simulado: (e.target.value || undefined) as FiltrosDaTela["simulado"] })
        }
      >
        <option value="">Todas</option>
        <option value="sim">Só simuladas</option>
        <option value="nao">Sem simuladas</option>
      </CampoSelecao>
      <CampoSelecao
        rotulo="Ordem"
        value={filtros.ordem}
        onChange={(e) => aplicar({ ordem: e.target.value as Ordem })}
      >
        {Object.entries(ROTULO_DA_ORDEM).map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </CampoSelecao>
      <CampoSelecao
        rotulo="Ver por"
        value={filtros.modo}
        onChange={(e) => aplicar({ modo: e.target.value as "causa" | "nota" })}
      >
        <option value="causa">Por causa</option>
        <option value="nota">Por nota</option>
      </CampoSelecao>
      {filtros.clienteId && (
        <Botao variante="secundario" onClick={() => aplicar({ clienteId: undefined })}>
          Remover o filtro de cliente
        </Botao>
      )}
    </Bloco>
  );
}

function CausasAbertas({
  filtros,
  aplicar,
  resumo,
}: Comum & { resumo: ReturnType<typeof useResumo> }) {
  const causas = useCausas(filtrosDeCausas(filtros), filtros.modo === "causa");
  const g = resumo.data?.geral;
  const temFiltro = Boolean(
    filtros.severidade ||
    filtros.codigo ||
    filtros.clienteId ||
    filtros.responsavel ||
    filtros.competencia ||
    filtros.simulado,
  );

  let corpo;
  if (filtros.modo === "nota") {
    corpo = <NotasComPendencia filtros={filtros} aplicar={aplicar} />;
  } else if (causas.isPending) corpo = <Carregando texto="Carregando as causas…" />;
  else if (causas.isError)
    corpo = (
      <EstadoErro
        mensagem={textoDoErroDaAnalise(causas.error)}
        aoTentarDeNovo={() => causas.refetch()}
      />
    );
  else {
    const lista = causas.data.dados;
    let vazio: ReactNode;
    if (temFiltro)
      vazio = (
        <EstadoVazio
          titulo="Nenhuma causa com esses filtros"
          acao={
            <Botao
              variante="secundario"
              onClick={() =>
                aplicar({
                  severidade: undefined,
                  codigo: undefined,
                  clienteId: undefined,
                  responsavel: undefined,
                  competencia: undefined,
                  simulado: undefined,
                })
              }
            >
              Limpar filtros
            </Botao>
          }
        />
      );
    else if (g && g.notasConferidas === 0 && g.naoApuradas === 0 && g.semAnalise === 0)
      vazio = (
        <EstadoVazio
          titulo="Ainda não há nada conferido."
          acao={<LinkBotao href={PONTES.importar.caminho()}>Importar notas</LinkBotao>}
        />
      );
    else if (g && (g.naoApuradas > 0 || g.semAnalise > 0))
      vazio = (
        <EstadoVazio
          titulo={`Nenhuma pendência aberta, mas ${g.naoApuradas + g.semAnalise} notas esperam conferência ou conferência à mão`}
          acao={
            <LinkBotao href="/pendencias?aba=a-conferir" variante="secundario">
              Ver as notas para conferir à mão
            </LinkBotao>
          }
        />
      );
    else vazio = <EstadoVazio titulo="Nenhuma pendência aberta" />;
    // A lista fica sempre montada: quando a última causa sai, o aviso com Desfazer continua na tela.
    corpo = (
      <>
        <ListaDeCausas causas={lista} rotulo="Causas abertas" modo="aberta" vazio={vazio} />
        {lista.length > 0 && (
          <Paginacao
            paginacao={causas.data.paginacao}
            ocupado={causas.isFetching}
            aoMudar={(pagina) => aplicar({ pagina })}
          />
        )}
      </>
    );
  }
  return (
    <>
      <Filtros filtros={filtros} aplicar={aplicar} resumo={resumo} />
      {corpo}
    </>
  );
}

function CausasBaixadas({ filtros, aplicar }: Comum) {
  const causas = useCausas(filtrosDeCausas(filtros));
  const rotulo = ROTULO_DA_ABA[filtros.aba];
  if (causas.isPending) return <Carregando texto="Carregando as causas…" />;
  if (causas.isError)
    return (
      <EstadoErro
        mensagem={textoDoErroDaAnalise(causas.error)}
        aoTentarDeNovo={() => causas.refetch()}
      />
    );
  if (causas.data.dados.length === 0)
    return (
      <EstadoVazio
        titulo={filtros.aba === "resolvidas" ? "Nenhuma causa resolvida" : "Nenhuma causa ignorada"}
      />
    );
  return (
    <>
      <ListaDeCausas
        causas={causas.data.dados}
        rotulo={rotulo}
        modo={filtros.aba === "resolvidas" ? "corrigida" : "ignorada"}
        mostrarAjuda={false}
      />
      <Paginacao
        paginacao={causas.data.paginacao}
        ocupado={causas.isFetching}
        aoMudar={(pagina) => aplicar({ pagina })}
      />
    </>
  );
}

function NotasComPendencia({ filtros, aplicar }: Comum) {
  const notas = useNotas({
    comPendenciaAberta: "sim",
    clienteId: filtros.clienteId,
    competencia: filtros.competencia,
    pagina: filtros.pagina,
    porPagina: 20,
  });
  if (notas.isPending) return <Carregando texto="Carregando as notas…" />;
  if (notas.isError)
    return (
      <EstadoErro
        mensagem={textoDoErroDaAnalise(notas.error)}
        aoTentarDeNovo={() => notas.refetch()}
      />
    );
  if (notas.data.dados.length === 0)
    return <EstadoVazio titulo="Nenhuma nota com pendência aberta" />;
  return (
    <Bloco>
      <Tabela legenda="Notas com pendência aberta" larguraMinima={820}>
        <thead>
          <tr>
            <Th>Nota</Th>
            <Th>Cliente</Th>
            <Th>Emissão</Th>
            <Th>Valor</Th>
            <Th>Gravidade</Th>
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
              </Td>
              <Td>{n.clienteNome}</Td>
              <Td>{formatarData(n.emitidaEm)}</Td>
              <Td>{formatarReais(n.valorTotal)}</Td>
              <Td>{n.piorSeveridade ? <SeloDeSeveridade severidade={n.piorSeveridade} /> : "—"}</Td>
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
        aoMudar={(pagina) => aplicar({ pagina })}
      />
    </Bloco>
  );
}

function ParaConferir({ filtros, aplicar }: Comum) {
  const notas = useNotas({
    resultado: "nao_apurado",
    clienteId: filtros.clienteId,
    competencia: filtros.competencia,
    pagina: filtros.pagina,
    porPagina: 20,
  });
  const catalogo = useCatalogo();
  return (
    <div className="flex flex-col gap-4">
      <details className="rounded-bloco border border-borda bg-superficie p-4">
        <summary className="min-h-11 cursor-pointer font-semibold">
          O que cada motivo quer dizer
        </summary>
        {catalogo.isPending ? (
          <Carregando texto="Carregando os motivos…" />
        ) : catalogo.isError ? (
          <EstadoErro
            mensagem={textoDoErroDaAnalise(catalogo.error)}
            aoTentarDeNovo={() => catalogo.refetch()}
          />
        ) : (
          <dl className="mt-3 flex flex-col gap-3">
            {catalogo.data.motivos.map((m) => (
              <div key={m.motivo}>
                <dt className="font-semibold">{m.titulo}</dt>
                <dd className="text-texto-suave">{m.oQueFazer}</dd>
              </div>
            ))}
          </dl>
        )}
      </details>
      {notas.isPending ? (
        <Carregando texto="Carregando as notas…" />
      ) : notas.isError ? (
        <EstadoErro
          mensagem={textoDoErroDaAnalise(notas.error)}
          aoTentarDeNovo={() => notas.refetch()}
        />
      ) : notas.data.dados.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma nota para conferir à mão"
          texto="Notas que o Conforma não conseguiu conferir sozinho aparecem aqui."
        />
      ) : (
        <Bloco>
          <Tabela legenda="Notas para conferir à mão" larguraMinima={820}>
            <thead>
              <tr>
                <Th>Nota</Th>
                <Th>Cliente</Th>
                <Th>Emissão</Th>
                <Th>Valor</Th>
                <Th>Situação</Th>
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
                  </Td>
                  <Td>
                    <Link href={`/clientes/${n.clienteId}`}>{n.clienteNome}</Link>
                  </Td>
                  <Td>{formatarData(n.emitidaEm)}</Td>
                  <Td>{formatarReais(n.valorTotal)}</Td>
                  <Td>
                    <SeloDoResultado resultado={n.resultado} simulado={n.simulado} />
                  </Td>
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
            aoMudar={(pagina) => aplicar({ pagina })}
          />
        </Bloco>
      )}
    </div>
  );
}

const SITUACOES = [
  { valor: "aberta", rotulo: "Abertas" },
  { valor: "chegou", rotulo: "Chegaram" },
  { valor: "ignorada", rotulo: "Ignoradas" },
] as const;
const OPCOES_FALTANDO = Object.entries(ROTULO_DO_MOTIVO_DE_FALTANDO).map(([valor, texto]) => ({
  valor,
  texto,
}));

function NotasFaltando({
  filtros,
  aplicar,
  podeEscrever,
  desabilitado,
}: Comum & { podeEscrever: boolean; desabilitado: boolean }) {
  const [situacao, setSituacao] = useState<(typeof SITUACOES)[number]["valor"]>("aberta");
  const lista = useFaltando({
    situacao,
    clienteId: filtros.clienteId,
    pagina: filtros.pagina,
    porPagina: 20,
  });
  const ignorar = useIgnorarFaltando();
  const [alvo, setAlvo] = useState<NotaFaltando | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Situação" className="flex flex-wrap gap-1.5">
        {SITUACOES.map((s) => (
          <button
            key={s.valor}
            type="button"
            aria-pressed={situacao === s.valor}
            onClick={() => setSituacao(s.valor)}
            className={`min-h-11 cursor-pointer rounded-full border px-4 font-semibold ${
              situacao === s.valor
                ? "border-primaria bg-primaria text-white"
                : "border-borda-campo bg-superficie text-texto"
            }`}
          >
            {s.rotulo}
          </button>
        ))}
      </div>
      {!podeEscrever && <p className="text-texto-suave">{TEXTO_DE_LEITURA}</p>}
      {lista.isPending ? (
        <Carregando texto="Carregando as notas faltando…" />
      ) : lista.isError ? (
        <EstadoErro
          mensagem={textoDoErroDaAnalise(lista.error)}
          aoTentarDeNovo={() => lista.refetch()}
        />
      ) : lista.data.dados.length === 0 ? (
        <EstadoVazio titulo="Nenhuma nota faltando" />
      ) : (
        <Bloco>
          <ul aria-label="Notas faltando" className="m-0 flex list-none flex-col gap-3 p-0">
            {lista.data.dados.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {textoDoFaltando(f)} · <span className="text-texto-suave">{f.clienteNome}</span>
                  {f.motivo ? ` · ${ROTULO_DO_MOTIVO_DE_FALTANDO[f.motivo]}` : ""}
                </span>
                <span className="flex flex-wrap gap-2">
                  {f.situacao === "aberta" && (
                    <LinkBotao href={PONTES.linkDeEnvio.caminho(f.clienteId)} variante="secundario">
                      Pedir ao cliente
                    </LinkBotao>
                  )}
                  {podeEscrever && f.situacao === "aberta" && (
                    <Botao variante="secundario" disabled={desabilitado} onClick={() => setAlvo(f)}>
                      Ignorar…
                    </Botao>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <Paginacao
            paginacao={lista.data.paginacao}
            ocupado={lista.isFetching}
            aoMudar={(pagina) => aplicar({ pagina })}
          />
        </Bloco>
      )}
      <DialogoDeIgnorar
        aberto={alvo !== null}
        aoFechar={() => setAlvo(null)}
        opcoes={OPCOES_FALTANDO}
        enviando={ignorar.isPending}
        erro={ignorar.error ? textoDoErroDaAnalise(ignorar.error) : null}
        aoConfirmar={(motivo) =>
          alvo &&
          ignorar.mutate(
            { id: alvo.id, motivo: motivo as keyof typeof ROTULO_DO_MOTIVO_DE_FALTANDO },
            { onSuccess: () => setAlvo(null) },
          )
        }
      />
    </div>
  );
}
