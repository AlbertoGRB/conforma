"use client";

import { interpretarBusca } from "@conforma/dominio/classificacao";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import type { ClassificacaoEncontrada, VersaoDasTabelas } from "@/shared/contratos/v1-ferramentas";
import { TAMANHO_MAXIMO_DA_BUSCA } from "@/shared/contratos/v1-ferramentas";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData } from "@/shared/lib/formatacao";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoTexto } from "@/shared/ui/campo";
import { Aviso } from "@/shared/ui/aviso";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { useClassificacoes } from "../hooks/use-classificacoes";
import { formatarNbs, formatarNcm, formatarReducao } from "../model/formatos";

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="shrink-0 text-sm font-semibold text-texto-suave sm:w-40">{rotulo}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function CartaoDaClassificacao({ c }: { c: ClassificacaoEncontrada }) {
  const id = useId();
  return (
    <article
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-bloco border border-borda bg-fundo p-4"
    >
      <div className="flex flex-col gap-1">
        <h4 id={id} className="font-mono text-base font-semibold">
          {c.codigo}
        </h4>
        <p className="font-semibold">{c.descricao}</p>
      </div>
      <dl className="flex flex-col gap-2">
        <Linha rotulo="CST">
          {c.cst} · {c.cstDescricao}
        </Linha>
        <Linha rotulo="Tratamento">{c.tratamento || "—"}</Linha>
        <Linha rotulo="Tipo de alíquota">{c.tipoAliquota || "—"}</Linha>
        <Linha rotulo="Redução da CBS">{formatarReducao(c.reducaoCbs)}</Linha>
        <Linha rotulo="Redução do IBS">
          Estado {formatarReducao(c.reducaoIbsUf)} · Município {formatarReducao(c.reducaoIbsMun)}
        </Linha>
        <Linha rotulo="Item da nota">{c.nomenclatura || "—"}</Linha>
        <Linha rotulo="Vale em">{c.documentos.length > 0 ? c.documentos.join(", ") : "—"}</Linha>
        <Linha rotulo="Atualizada em">{c.atualizadaEm ? formatarData(c.atualizadaEm) : "—"}</Linha>
      </dl>
      {c.fundamentacao.length > 0 && (
        <details className="rounded-campo border border-borda bg-superficie px-3 py-2">
          <summary className="min-h-9 cursor-pointer py-1 font-semibold">
            Fundamentação legal
          </summary>
          <div className="flex flex-col gap-3 pt-2">
            {c.fundamentacao.map((f, i) => (
              <div key={`${f.textoCurto}-${i}`} className="flex flex-col gap-1">
                <p className="font-semibold">{f.textoCurto}</p>
                <p className="whitespace-pre-line">{f.texto}</p>
                {f.referencia && <p className="text-sm text-texto-fraco">{f.referencia}</p>}
              </div>
            ))}
          </div>
        </details>
      )}
    </article>
  );
}

function LinhaDaVersao({ v }: { v: VersaoDasTabelas }) {
  return (
    <p className="text-sm text-texto-fraco">
      Tabelas do motor da Receita, versão {v.versaoDb} (base de {formatarData(v.dataVersaoDb)}),
      consultadas pela vigência de {formatarData(v.dataReferencia)} e copiadas em{" "}
      {formatarData(v.copiadaEm)}.
    </p>
  );
}

export function ConsultaDeClassificacao() {
  const [texto, setTexto] = useState("");
  const [enviada, setEnviada] = useState<string | null>(null);
  const [erroDoCampo, setErroDoCampo] = useState<string | undefined>();
  const consulta = useClassificacoes(enviada);

  function buscar(busca: string) {
    const interpretada = interpretarBusca(busca);
    if (!interpretada.ok) {
      setErroDoCampo(
        interpretada.motivo === "curta"
          ? "Digite pelo menos 2 caracteres."
          : "A busca é grande demais. Use até 10 palavras e 20 dígitos.",
      );
      return;
    }
    setErroDoCampo(undefined);
    setEnviada(busca.trim());
  }

  function aoEnviar(e: FormEvent) {
    e.preventDefault();
    buscar(texto);
  }

  const r = consulta.data;
  const achou = r && (r.classificacoes.length > 0 || r.ncms.length > 0 || r.nbs.length > 0);

  return (
    <Bloco aria-labelledby="titulo-consulta" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-consulta" className="text-xl font-semibold">
          Consulta de classificação
        </h2>
        <p className="text-texto-suave">
          Descubra a classificação tributária de um item. Busque por cClassTrib, CST, NCM, NBS ou
          por uma palavra da descrição. Os dados vêm das tabelas oficiais da Receita.
        </p>
      </div>

      <form
        onSubmit={aoEnviar}
        noValidate
        className="flex flex-col gap-3 sm:flex-row sm:items-start"
      >
        <div className="min-w-0 flex-1">
          <CampoTexto
            rotulo="Código ou palavra"
            dica="Exemplos: 000001, 011, 22030000, transporte."
            erro={erroDoCampo}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={TAMANHO_MAXIMO_DA_BUSCA}
            autoComplete="off"
            name="busca"
          />
        </div>
        <Botao type="submit" carregando={consulta.isFetching} className="sm:mt-[1.625rem]">
          Buscar
        </Botao>
      </form>

      {consulta.isFetching && !r && <Carregando texto="Buscando…" />}
      {consulta.isError && (
        <EstadoErro
          mensagem={mensagemParaPessoa(consulta.error)}
          aoTentarDeNovo={() => void consulta.refetch()}
        />
      )}

      {r && (
        <div className="flex flex-col gap-4" aria-live="polite">
          {r.versao ? (
            <LinhaDaVersao v={r.versao} />
          ) : (
            <Aviso tom="atencao">
              As tabelas da Receita ainda não foram copiadas para o Conforma. Tente de novo mais
              tarde.
            </Aviso>
          )}

          {!achou && r.versao && (
            <EstadoVazio
              titulo="Nada encontrado"
              texto="Tente outro código ou uma palavra da descrição, como a atividade ou o produto."
            />
          )}

          {r.classificacoes.length > 0 && (
            <section aria-labelledby="titulo-classificacoes" className="flex flex-col gap-3">
              <h3 id="titulo-classificacoes" className="text-lg font-semibold">
                Classificações encontradas
              </h3>
              {r.cortou && (
                <p className="text-sm text-atencao">
                  Mostrando as 50 primeiras. Digite mais do código ou da descrição para afinar.
                </p>
              )}
              {r.classificacoes.map((c) => (
                <CartaoDaClassificacao key={c.codigo} c={c} />
              ))}
            </section>
          )}

          {r.ncms.length > 0 && (
            <section aria-labelledby="titulo-ncm" className="flex flex-col gap-2">
              <h3 id="titulo-ncm" className="text-lg font-semibold">
                NCM encontrados
              </h3>
              <ul className="flex flex-col gap-1.5">
                {r.ncms.map((n) => (
                  <li key={n.ncm} className="flex flex-wrap gap-x-3">
                    <span className="font-mono font-semibold">{formatarNcm(n.ncm)}</span>
                    <span>{n.descricao}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-texto-fraco">
                A Receita só confere o NCM de cada classificação ao validar uma nota, por isso aqui
                aparece a descrição do NCM. Para ver a regra, busque o cClassTrib.
              </p>
            </section>
          )}

          {r.nbs.length > 0 && (
            <section aria-labelledby="titulo-nbs" className="flex flex-col gap-2">
              <h3 id="titulo-nbs" className="text-lg font-semibold">
                NBS encontradas
              </h3>
              <ul className="flex flex-col gap-2">
                {r.nbs.map((n) => (
                  <li key={n.nbs} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono font-semibold">{formatarNbs(n.nbs)}</span>
                    <span className="min-w-0 flex-1">{n.descricao}</span>
                    <Botao
                      variante="texto"
                      aria-label={`Ver classificações da NBS ${formatarNbs(n.nbs)}`}
                      onClick={() => {
                        setTexto(n.nbs);
                        buscar(n.nbs);
                      }}
                    >
                      Ver classificações
                    </Botao>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Bloco>
  );
}
