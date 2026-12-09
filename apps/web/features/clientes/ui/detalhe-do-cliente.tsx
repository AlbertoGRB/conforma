"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { formatarCnpj } from "@conforma/dominio/cnpj";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { ROTULO_ENQUADRAMENTO } from "@/shared/lib/rotulos";
import {
  competenciaPadrao,
  LinkDePonte,
  PONTES,
  SeletorDePeriodo,
  SeloDoFechamento,
} from "@/features/analise";
import { LinksDoCliente } from "@/features/link-envio";
import { CausasDoCliente } from "./causas-do-cliente";
import { useEu } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { Abas } from "@/shared/ui/abas";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { useCliente, useExcluirCliente } from "../hooks/use-clientes";
import { ContatosDoCliente } from "./contatos-do-cliente";
import { NotasDoCliente } from "./notas-do-cliente";
import { SimplesDoCliente } from "./simples-do-cliente";
import { VisaoGeralDoCliente } from "./visao-geral-do-cliente";
import { FormularioCliente } from "./formulario-cliente";

export function DetalheDoCliente({
  id,
  abaInicial,
  agora,
}: {
  id: string;
  abaInicial?: string | undefined;
  agora?: Date;
}) {
  const roteador = useRouter();
  const eu = useEu();
  const cliente = useCliente(id);
  const excluir = useExcluirCliente(id);
  const [confirmando, setConfirmando] = useState(false);
  const [aba, setAba] = useState(abaInicial);
  const hoje = useMemo(() => agora ?? new Date(), [agora]);
  const padrao = useMemo(() => competenciaPadrao(hoje), [hoje]);
  const [competencia, setCompetencia] = useState(padrao);

  if (cliente.isPending) return <Carregando texto="Carregando o cliente…" />;
  if (cliente.isError) {
    if (cliente.error instanceof ErroDeApi && cliente.error.codigo === "NAO_ENCONTRADO") {
      return (
        <EstadoVazio
          titulo="Não achamos esse cliente"
          texto="Ele pode ter sido excluído ou o link está errado."
          acao={<LinkBotao href="/clientes">Voltar para os clientes</LinkBotao>}
        />
      );
    }
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(cliente.error)}
        aoTentarDeNovo={() => cliente.refetch()}
      />
    );
  }

  const c = cliente.data;
  const papel = eu.data?.papel;
  const podeEditar = papel === "dono" || papel === "analista";
  const souDono = papel === "dono";

  return (
    <>
      <nav aria-label="Caminho" className="text-sm text-texto-suave">
        <Link href="/clientes" className="underline underline-offset-2">
          Clientes
        </Link>{" "}
        <span aria-hidden="true">›</span> {c.razaoSocial}
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[30px] leading-tight font-semibold">{c.razaoSocial}</h1>
          <p className="flex flex-wrap items-center gap-x-2 text-texto-suave">
            <span className="font-mono">{formatarCnpj(c.cnpj)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {c.enquadramento
                ? ROTULO_ENQUADRAMENTO[c.enquadramento]
                : "Enquadramento não informado"}
            </span>
            {c.uf && (
              <>
                <span aria-hidden="true">·</span>
                <span>{c.uf}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Responsável: {c.responsavel?.nome ?? "ninguém ainda"}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          <SeletorDePeriodo valor={competencia} aoMudar={setCompetencia} />
          <SeloDoFechamento competencia={competencia} aoMudar={setCompetencia} agora={hoje} />
          <LinkBotao href={PONTES.importar.caminho()} variante="secundario">
            Importar notas
          </LinkBotao>
          <LinkDePonte ponte={PONTES.avisarCliente} args={[c.id]}>
            Avisar o cliente
          </LinkDePonte>
          <LinkDePonte ponte={PONTES.relatorioDoCliente} args={[c.id, competencia]}>
            Relatório do cliente
          </LinkDePonte>
        </div>
        {souDono && !confirmando && (
          <Botao variante="perigo" onClick={() => setConfirmando(true)}>
            Excluir cliente
          </Botao>
        )}
      </div>

      {confirmando && (
        <Aviso tom="atencao" titulo="Excluir este cliente?">
          <p>Os contatos dele também são apagados. Isso não tem volta.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Botao
              variante="perigo"
              carregando={excluir.isPending}
              onClick={() =>
                excluir.mutate(undefined, { onSuccess: () => roteador.replace("/clientes") })
              }
            >
              Sim, excluir
            </Botao>
            <Botao variante="secundario" onClick={() => setConfirmando(false)}>
              Não
            </Botao>
          </div>
          {excluir.isError && (
            <p className="mt-2 font-semibold">{mensagemParaPessoa(excluir.error)}</p>
          )}
        </Aviso>
      )}

      <Abas
        key={aba ?? "inicial"}
        rotulo="Seções do cliente"
        abaInicial={aba}
        abas={[
          {
            id: "visao",
            rotulo: "Visão geral",
            conteudo: (
              <Bloco>
                <VisaoGeralDoCliente
                  clienteId={c.id}
                  regime={c.regime}
                  competencia={competencia}
                  aoIrParaAba={setAba}
                />
              </Bloco>
            ),
          },
          {
            id: "pendencias",
            rotulo: "Pendências",
            conteudo: (
              <Bloco>
                <CausasDoCliente clienteId={c.id} />
              </Bloco>
            ),
          },
          {
            id: "notas",
            rotulo: "Notas",
            conteudo: (
              <Bloco>
                <NotasDoCliente clienteId={c.id} competencia={competencia} />
              </Bloco>
            ),
          },
          ...(c.regime === "simples" || c.regime === null
            ? [
                {
                  id: "simples",
                  rotulo: "Simples",
                  conteudo: (
                    <Bloco>
                      <SimplesDoCliente clienteId={c.id} />
                    </Bloco>
                  ),
                },
              ]
            : []),
          {
            id: "cadastro",
            rotulo: "Cadastro",
            conteudo: (
              <Bloco className="max-w-3xl">
                <FormularioCliente
                  cliente={c}
                  somenteLeitura={!podeEditar}
                  aoSalvar={() => undefined}
                />
              </Bloco>
            ),
          },
          {
            id: "contatos",
            rotulo: "Contatos",
            conteudo: (
              <Bloco>
                <ContatosDoCliente clienteId={c.id} podeEditar={podeEditar} />
              </Bloco>
            ),
          },
          {
            id: "link-de-envio",
            rotulo: "Link de envio",
            conteudo: (
              <Bloco>
                <LinksDoCliente clienteId={c.id} podeEditar={podeEditar} />
              </Bloco>
            ),
          },
        ]}
      />
    </>
  );
}
