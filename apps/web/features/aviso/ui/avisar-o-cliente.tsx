"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Contato } from "@/shared/contratos/v1";
import type { Causa } from "@/shared/contratos/v1-analise";
import {
  TETO_DE_ITENS_DO_AVISO,
  type Aviso,
  type RascunhoDoAviso,
} from "@/shared/contratos/v1-aviso";
import type { CanalMensagem } from "@/shared/contratos/v1-whatsapp";
import { useEu } from "@/features/sessao";
import { ErroDeApi } from "@/shared/lib/chamar-api";
import { Aviso as Alerta } from "@/shared/ui/aviso";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoAreaDeTexto, CampoMarcacao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro, EstadoVazio, SemPermissao } from "@/shared/ui/estados";
import { useDadosDoAviso, useEnviarAviso, usePedirRascunho } from "../hooks/use-aviso";
import { fraseDoErroDoAviso } from "../model/frases";
import { AcompanhamentoDoAviso } from "./acompanhamento-do-aviso";

function canalInicial(contato: Contato | undefined): CanalMensagem {
  if (!contato) return "whatsapp";
  if (contato.canalPreferido === "email" && contato.email) return "email";
  if (contato.telefone) return "whatsapp";
  return contato.email ? "email" : "whatsapp";
}

function Etiqueta({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex min-h-7 items-center rounded-full border border-primaria-borda bg-primaria-clara px-3 text-sm font-semibold text-primaria-texto">
      {children}
    </span>
  );
}

export function AvisarOCliente({
  clienteId,
  causaIds,
  notaId,
}: {
  clienteId: string;
  causaIds: string[];
  notaId?: string | undefined;
}) {
  const eu = useEu();
  const { cliente, contatos, causas, whatsapp } = useDadosDoAviso(clienteId);
  const pedir = usePedirRascunho();
  const enviar = useEnviarAviso();

  const [marcadas, setMarcadas] = useState<string[] | null>(null);
  const [contatoEscolhido, setContatoEscolhido] = useState<string | null>(null);
  const [canalEscolhido, setCanalEscolhido] = useState<CanalMensagem | null>(null);
  const [rascunho, setRascunho] = useState<RascunhoDoAviso | null>(null);
  const [texto, setTexto] = useState("");
  const [assunto, setAssunto] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [enviado, setEnviado] = useState<Aviso | null>(null);
  const chave = useRef<string | null>(null);

  const papel = eu.data?.papel;
  if (eu.isPending || cliente.isPending || contatos.isPending || causas.isPending) {
    return <Carregando texto="Carregando o cliente, os contatos e as pendências…" />;
  }
  if (papel === "leitura" || papel === null) return <SemPermissao />;
  if (cliente.isError || contatos.isError || causas.isError) {
    const erro = cliente.error ?? contatos.error ?? causas.error;
    if (erro instanceof ErroDeApi && erro.codigo === "NAO_ENCONTRADO") {
      return (
        <EstadoVazio
          titulo="Não achamos esse cliente"
          acao={<LinkBotao href="/clientes">Voltar para os clientes</LinkBotao>}
        />
      );
    }
    return (
      <EstadoErro
        mensagem={fraseDoErroDoAviso(erro)}
        aoTentarDeNovo={() => {
          void cliente.refetch();
          void contatos.refetch();
          void causas.refetch();
        }}
      />
    );
  }

  const c = cliente.data;
  const nome = c.nomeFantasia ?? c.razaoSocial;
  const abertas = causas.data.dados;
  const selecionadas =
    marcadas ??
    causaIds.filter((id) => abertas.some((a) => a.id === id)).slice(0, TETO_DE_ITENS_DO_AVISO);
  const elegiveis = contatos.data.filter((x) => x.recebeAvisos);
  const contato = elegiveis.find((x) => x.id === contatoEscolhido) ?? elegiveis[0];
  const canal = canalEscolhido ?? canalInicial(contato);
  const canalDisponivel = canal === "whatsapp" ? !!contato?.telefone : !!contato?.email;
  const whatsappCaido = whatsapp.data !== undefined && whatsapp.data.situacao !== "conectado";
  const prontoParaPedir = !!contato && canalDisponivel && selecionadas.length > 0;

  if (enviado) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-[30px] leading-tight font-semibold">Avisar {nome}</h1>
        <AcompanhamentoDoAviso inicial={enviado} clienteId={clienteId} />
      </div>
    );
  }

  /** Mudou a escolha: o texto antigo não vale mais. */
  function mudou() {
    setRascunho(null);
    chave.current = null;
    pedir.reset();
    enviar.reset();
  }

  function alternar(causa: Causa) {
    mudou();
    setMarcadas(
      selecionadas.includes(causa.id)
        ? selecionadas.filter((id) => id !== causa.id)
        : [...selecionadas, causa.id],
    );
  }

  function itensDoPedido() {
    return selecionadas.map((causaId) =>
      notaId && causaIds.includes(causaId) ? { causaId, notaIds: [notaId] } : { causaId },
    );
  }

  function preparar() {
    if (!contato) return;
    pedir.mutate(
      { clienteId, contatoId: contato.id, canal, itens: itensDoPedido() },
      {
        onSuccess: (r) => {
          setRascunho(r);
          setTexto(r.texto);
          setAssunto(r.assunto);
          chave.current = null;
        },
      },
    );
  }

  function enviarAgora() {
    if (!contato || !rascunho) return;
    chave.current ??= crypto.randomUUID();
    enviar.mutate(
      {
        chave: chave.current,
        corpo: {
          clienteId,
          contatoId: contato.id,
          canal,
          itens: itensDoPedido(),
          assunto,
          texto,
          origemDoTexto: rascunho.origem,
          editado: texto !== rascunho.texto,
        },
      },
      { onSuccess: (aviso) => setEnviado(aviso) },
    );
  }

  async function copiar() {
    await navigator.clipboard.writeText(texto);
    setCopiado(true);
  }

  const editado = rascunho !== null && texto !== rascunho.texto;
  const erro = pedir.error ?? enviar.error;

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Caminho" className="text-sm text-texto-suave">
        <Link href={`/clientes/${clienteId}`} className="underline underline-offset-2">
          {nome}
        </Link>{" "}
        <span aria-hidden="true">›</span> Avisar o cliente
      </nav>
      <div className="flex flex-col gap-1">
        <h1 className="text-[30px] leading-tight font-semibold">Avisar {nome}</h1>
        <p className="text-texto-suave">
          Junte o que está aberto numa mensagem só. Confira, ajuste se quiser e envie.
        </p>
      </div>

      {whatsappCaido && (
        <Alerta tom="atencao" titulo="WhatsApp desconectado">
          O WhatsApp do escritório está desconectado. O aviso por WhatsApp sai por e-mail, quando o
          contato tem e-mail.
        </Alerta>
      )}

      <Bloco aria-labelledby="titulo-itens" className="flex flex-col gap-2">
        <h2 id="titulo-itens" className="text-xl font-semibold">
          O que entra na mensagem
        </h2>
        {abertas.length === 0 ? (
          <p className="text-texto-suave">Este cliente não tem pendência aberta para avisar.</p>
        ) : (
          <>
            <p className="text-sm text-texto-suave">
              No máximo {TETO_DE_ITENS_DO_AVISO} itens por aviso.
            </p>
            {abertas.map((causa) => {
              const marcada = selecionadas.includes(causa.id);
              return (
                <CampoMarcacao
                  key={causa.id}
                  checked={marcada}
                  disabled={!marcada && selecionadas.length >= TETO_DE_ITENS_DO_AVISO}
                  onChange={() => alternar(causa)}
                  rotulo={
                    <>
                      <span className="font-semibold">{causa.exemplo.titulo}</span>
                      <span className="block text-sm text-texto-suave">
                        {causa.notasAbertas === 1 ? "1 nota" : `${causa.notasAbertas} notas`}
                      </span>
                    </>
                  }
                />
              );
            })}
          </>
        )}
      </Bloco>

      <Bloco aria-labelledby="titulo-contato" className="flex flex-col gap-4">
        <h2 id="titulo-contato" className="text-xl font-semibold">
          Para quem e por onde
        </h2>
        {elegiveis.length === 0 ? (
          <Alerta tom="atencao">
            Nenhum contato deste cliente recebe avisos.{" "}
            <Link href={`/clientes/${clienteId}`}>Abra o cadastro do cliente</Link> para escolher
            quem recebe.
          </Alerta>
        ) : (
          <>
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-semibold">Contato</legend>
              {elegiveis.map((x) => (
                <label key={x.id} className="flex min-h-11 items-center gap-3">
                  <input
                    type="radio"
                    name="contato"
                    className="size-5 accent-primaria"
                    checked={contato?.id === x.id}
                    onChange={() => {
                      mudou();
                      setContatoEscolhido(x.id);
                      setCanalEscolhido(null);
                    }}
                  />
                  <span>
                    {x.nome}
                    {x.cargo && <span className="text-texto-suave"> · {x.cargo}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-semibold">Enviar por</legend>
              {(["whatsapp", "email"] as const).map((opcao) => {
                const tem = opcao === "whatsapp" ? !!contato?.telefone : !!contato?.email;
                return (
                  <label key={opcao} className="flex min-h-11 items-center gap-3">
                    <input
                      type="radio"
                      name="canal"
                      className="size-5 accent-primaria"
                      disabled={!tem}
                      checked={canal === opcao}
                      onChange={() => {
                        mudou();
                        setCanalEscolhido(opcao);
                      }}
                    />
                    <span>
                      {opcao === "whatsapp" ? "WhatsApp" : "E-mail"}
                      {!tem && <span className="text-texto-suave"> (o contato não tem)</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </>
        )}
        <div>
          <Botao carregando={pedir.isPending} disabled={!prontoParaPedir} onClick={preparar}>
            Preparar mensagem
          </Botao>
        </div>
      </Bloco>

      <p role="status" className="sr-only">
        {pedir.isPending ? "Preparando a mensagem…" : enviar.isPending ? "Enviando o aviso…" : ""}
      </p>
      {erro && <Alerta tom="erro">{fraseDoErroDoAviso(erro)}</Alerta>}

      {rascunho && (
        <Bloco aria-labelledby="titulo-previa" className="flex flex-col gap-4">
          <h2 id="titulo-previa" className="text-xl font-semibold">
            Prévia da mensagem
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {editado ? (
              <Etiqueta>Texto editado</Etiqueta>
            ) : rascunho.origem === "ia" ? (
              <Etiqueta>Texto sugerido</Etiqueta>
            ) : (
              <Etiqueta>Texto padrão</Etiqueta>
            )}
            {rascunho.origem === "reserva" && rascunho.motivo && (
              <span className="text-sm text-texto-suave">{rascunho.motivo}</span>
            )}
          </div>
          {rascunho.avisadasRecentemente > 0 && (
            <Alerta tom="atencao" titulo="Já avisado hoje">
              {rascunho.avisadasRecentemente === 1
                ? "1 pendência"
                : `${rascunho.avisadasRecentemente} pendências`}{" "}
              deste cliente já foram avisadas a este contato nas últimas 24 horas. Você pode enviar
              mesmo assim.
            </Alerta>
          )}
          {rascunho.canal !== canal && (
            <Alerta tom="info">
              Agora o aviso sairia por {rascunho.canal === "email" ? "e-mail" : "WhatsApp"}, e não
              por {canal === "email" ? "e-mail" : "WhatsApp"}.
            </Alerta>
          )}
          {canal === "email" && (
            <CampoTexto
              rotulo="Assunto"
              value={assunto}
              maxLength={150}
              onChange={(e) => {
                chave.current = null;
                setAssunto(e.target.value);
              }}
            />
          )}
          <CampoAreaDeTexto
            rotulo="Texto da mensagem"
            rows={10}
            maxLength={3000}
            value={texto}
            dica="Edite à vontade. O texto não pode ter CPF, CNPJ nem chave de acesso."
            onChange={(e) => {
              chave.current = null;
              setCopiado(false);
              setTexto(e.target.value);
            }}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <Botao
              carregando={enviar.isPending}
              disabled={texto.trim() === "" || assunto.trim() === ""}
              onClick={enviarAgora}
            >
              Enviar
            </Botao>
            <Botao variante="secundario" onClick={() => void copiar()}>
              Só copiar o texto
            </Botao>
            <p role="status" className="text-sm text-texto-suave">
              {copiado ? "Texto copiado." : ""}
            </p>
          </div>
          <details className="rounded-campo border border-borda p-3">
            <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">
              Ver o que a IA recebeu
            </summary>
            <p className="mb-2 text-sm text-texto-suave">
              Só os marcadores. Nomes, telefone e e-mail são preenchidos aqui, depois.
            </p>
            <pre
              tabIndex={0}
              className="max-h-72 overflow-auto rounded-campo bg-fundo p-3 font-mono text-sm"
            >
              {JSON.stringify(rascunho.pedidoParaIA, null, 2)}
            </pre>
          </details>
        </Bloco>
      )}
    </div>
  );
}
