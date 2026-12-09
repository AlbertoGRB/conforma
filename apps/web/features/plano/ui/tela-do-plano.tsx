"use client";

import { useState } from "react";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData } from "@/shared/lib/formatacao";
import { useEu } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro, SemPermissao } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import type { PainelDoPlano } from "@/shared/contratos/v1-plano";
import { useCancelarPlano, usePainelDoPlano } from "../hooks/use-plano";
import {
  mensagemDaAcaoDoPlano,
  ROTULO_DA_SITUACAO_DA_CONTA,
  TOM_DA_SITUACAO_DA_CONTA,
  textoDePessoas,
} from "../model/plano";
import { EscolhaDePlanos } from "./escolha-de-planos";
import { HistoricoDeCobrancas } from "./historico-de-cobrancas";

function Uso({ rotulo, usado, limite }: { rotulo: string; usado: number; limite: number | null }) {
  const texto =
    limite === null
      ? `${usado} ${rotulo} em uso, sem limite`
      : `${usado} de ${limite} ${rotulo} em uso`;
  return (
    <div className="flex flex-col gap-1">
      <p className="font-semibold">{texto}</p>
      {limite !== null && (
        <progress
          max={limite}
          value={Math.min(usado, limite)}
          aria-label={texto}
          className="h-3 w-full accent-primaria"
        />
      )}
    </div>
  );
}

function PlanoAtual({ painel }: { painel: PainelDoPlano }) {
  const { conta, plano, uso, planos } = painel;
  const proximo = conta.planoProximo && planos.find((p) => p.codigo === conta.planoProximo);

  return (
    <Bloco aria-labelledby="titulo-plano-atual" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="titulo-plano-atual" className="text-lg font-semibold">
          Plano {plano.nome}
        </h2>
        <Selo tom={TOM_DA_SITUACAO_DA_CONTA[conta.situacao]}>
          {ROTULO_DA_SITUACAO_DA_CONTA[conta.situacao]}
        </Selo>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Uso rotulo="CNPJs" usado={uso.cnpjs} limite={plano.limiteCnpjs} />
        <Uso
          rotulo={uso.pessoas === 1 ? "pessoa" : "pessoas"}
          usado={uso.pessoas}
          limite={plano.limitePessoas}
        />
      </div>

      <dl className="flex flex-col gap-1">
        {conta.situacao === "teste" && (
          <div className="flex flex-wrap gap-2">
            <dt className="text-texto-suave">Teste grátis até</dt>
            <dd className="font-semibold">{formatarData(conta.testeAte)}</dd>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <dt className="text-texto-suave">Próxima cobrança</dt>
          <dd className="font-semibold">
            {conta.proximoVencimento
              ? formatarData(conta.proximoVencimento)
              : "ainda não há cobrança agendada"}
          </dd>
        </div>
      </dl>
      <p className="text-sm text-texto-fraco">
        Limite do plano: {plano.limiteCnpjs} CNPJs e {textoDePessoas(plano.limitePessoas)}.
      </p>

      {proximo && (
        <Aviso titulo="Mudança de plano agendada">
          No próximo ciclo, o plano passa para {proximo.nome}.
        </Aviso>
      )}
    </Bloco>
  );
}

function CancelarAssinatura() {
  const cancelar = useCancelarPlano();
  const [confirmando, setConfirmando] = useState(false);
  const [motivo, setMotivo] = useState("");

  return (
    <Bloco aria-labelledby="titulo-cancelar" className="flex flex-col gap-3">
      <h2 id="titulo-cancelar" className="text-lg font-semibold">
        Cancelar a assinatura
      </h2>
      <p className="text-texto-suave">
        A conta fica só para leitura até o fim do período pago, com a exportação liberada. Os dados
        são apagados 90 dias depois, com aviso por e-mail aos 60 e aos 85 dias.
      </p>
      {!confirmando ? (
        <div>
          <Botao variante="perigo" onClick={() => setConfirmando(true)}>
            Cancelar assinatura
          </Botao>
        </div>
      ) : (
        <Aviso tom="atencao" titulo="Cancelar a assinatura?">
          <p>Você pode assinar de novo depois, enquanto os dados ainda estiverem guardados.</p>
          <div className="mt-3 max-w-md">
            <CampoTexto
              rotulo="Motivo (opcional)"
              value={motivo}
              maxLength={500}
              onChange={(e) => setMotivo(e.target.value)}
              dica="Ajuda a gente a melhorar."
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Botao
              variante="perigo"
              carregando={cancelar.isPending}
              onClick={() =>
                cancelar.mutate(motivo.trim() ? { motivo: motivo.trim() } : {}, {
                  onSuccess: () => setConfirmando(false),
                })
              }
            >
              Sim, cancelar
            </Botao>
            <Botao variante="secundario" onClick={() => setConfirmando(false)}>
              Não
            </Botao>
          </div>
          {cancelar.isError && (
            <p role="alert" className="mt-2 font-semibold">
              {mensagemDaAcaoDoPlano(cancelar.error)}
            </p>
          )}
        </Aviso>
      )}
    </Bloco>
  );
}

export function TelaDoPlano() {
  const eu = useEu();
  const painel = usePainelDoPlano();

  if (painel.isPending) return <Carregando texto="Carregando o plano…" />;
  if (painel.isError) {
    if (painel.error instanceof ErroDeApi && painel.error.codigo === "SEM_PERMISSAO") {
      return <SemPermissao texto="O plano e a cobrança só aparecem para quem é do escritório." />;
    }
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(painel.error)}
        aoTentarDeNovo={() => painel.refetch()}
      />
    );
  }

  const souDono = eu.data?.papel === "dono";
  const { situacao } = painel.data.conta;
  const temAssinatura = situacao === "ativa" || situacao === "atrasada" || situacao === "suspensa";

  return (
    <div className="flex flex-col gap-5">
      <PlanoAtual painel={painel.data} />
      {souDono && (painel.data.conta.somenteLeitura || situacao === "cancelada") && (
        <Aviso titulo="Leve os seus dados">
          <p>A exportação continua liberada com a conta assim, antes do apagamento dos dados.</p>
          <div className="mt-3">
            <LinkBotao href="/configuracoes/escritorio#exportar-dados" variante="secundario">
              Exportar dados do escritório
            </LinkBotao>
          </div>
        </Aviso>
      )}
      <EscolhaDePlanos painel={painel.data} souDono={souDono} />
      <HistoricoDeCobrancas souDono={souDono} />
      {souDono && temAssinatura && <CancelarAssinatura />}
    </div>
  );
}
