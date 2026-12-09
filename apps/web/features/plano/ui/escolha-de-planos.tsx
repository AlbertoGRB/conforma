"use client";

import { useState } from "react";
import type { PainelDoPlano, Plano } from "@/shared/contratos/v1-plano";
import { ErroDeApi } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Selo } from "@/shared/ui/marca";
import { useAssinar, useTrocarDePlano } from "../hooks/use-plano";
import {
  ehSubida,
  linkSeguro,
  mensagemDaAcaoDoPlano,
  precoPorMes,
  sobraAoDescer,
  textoDaSobra,
  textoDeCnpjs,
  textoDePessoas,
} from "../model/plano";

/** Na descida recusada, a tela diz quantos CNPJs ou pessoas precisam sair. */
function mensagemDaTroca(erro: unknown, novo: Plano, uso: PainelDoPlano["uso"]): string {
  if (
    erro instanceof ErroDeApi &&
    erro.codigo === "REGRA_DE_NEGOCIO" &&
    erro.detalhes.some((d) => d.codigo === "LIMITE_DO_PLANO")
  ) {
    const sobra = sobraAoDescer(uso, novo);
    if (sobra.cnpjs + sobra.pessoas > 0) return textoDaSobra(novo.nome, sobra);
  }
  return mensagemDaAcaoDoPlano(erro);
}

export function EscolhaDePlanos({ painel, souDono }: { painel: PainelDoPlano; souDono: boolean }) {
  const { conta, plano: atual, planos, uso } = painel;
  const assinar = useAssinar();
  const trocar = useTrocarDePlano();
  const [trocando, setTrocando] = useState<Plano | null>(null);
  const [faturaAberta, setFaturaAberta] = useState<string | null>(null);

  // No teste e depois do cancelamento ainda não há assinatura: o botão é "Assinar".
  // Teste vencido vira suspensa sem ter assinado: sem vencimento futuro, ainda não há assinatura.
  const semAssinatura =
    conta.situacao === "teste" ||
    conta.situacao === "cancelada" ||
    (conta.situacao === "suspensa" && conta.proximoVencimento === null);

  function assinarPlano(plano: Plano) {
    setFaturaAberta(null);
    assinar.mutate(
      { plano: plano.codigo },
      {
        onSuccess: ({ faturaUrl }) => {
          const link = linkSeguro(faturaUrl);
          setFaturaAberta(link);
          if (link) window.open(link, "_blank", "noopener,noreferrer");
        },
      },
    );
  }

  function confirmarTroca(plano: Plano) {
    trocar.mutate({ plano: plano.codigo }, { onSuccess: () => setTrocando(null) });
  }

  return (
    <section aria-labelledby="titulo-planos" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-planos" className="text-lg font-semibold">
          Planos
        </h2>
        <p className="text-texto-suave">
          O preço é por mês e muda com a quantidade de CNPJs monitorados. Você escolhe Pix, boleto
          ou cartão na fatura.
        </p>
        {!souDono && (
          <p className="text-sm text-texto-fraco">
            Só quem é dono do escritório assina ou muda de plano.
          </p>
        )}
      </div>

      {assinar.isError && <Aviso tom="erro">{mensagemDaAcaoDoPlano(assinar.error)}</Aviso>}
      {assinar.isSuccess && (
        <Aviso tom="sucesso" titulo="Fatura criada">
          {faturaAberta ? (
            <p>
              A fatura abriu em outra aba. Se não abriu,{" "}
              <a href={faturaAberta} target="_blank" rel="noopener noreferrer">
                abra a fatura aqui
              </a>
              . A conta fica ativa assim que o pagamento for confirmado.
            </p>
          ) : (
            <p>
              A fatura foi criada. Ela também aparece em &quot;Faturas&quot;, mais abaixo, com o
              link para pagar.
            </p>
          )}
        </Aviso>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {planos.map((plano) => {
          const ehAtual = plano.codigo === atual.codigo;
          const semPreco = plano.precoCentavos === null;
          const ocupado = assinar.isPending && assinar.variables?.plano === plano.codigo;
          return (
            <article
              key={plano.codigo}
              aria-labelledby={`plano-${plano.codigo}`}
              className={`flex flex-col gap-3 rounded-cartao bg-superficie p-5 ${
                ehAtual ? "border-2 border-primaria" : "border border-borda"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 id={`plano-${plano.codigo}`} className="text-lg font-semibold">
                  {plano.nome}
                </h3>
                {plano.recomendado && <Selo tom="info">Recomendado</Selo>}
                {ehAtual && !semAssinatura && <Selo tom="sucesso">Plano atual</Selo>}
              </div>
              <p className="font-semibold">{precoPorMes(plano.precoCentavos)}</p>
              <p className="text-texto-suave">
                {textoDeCnpjs(plano.limiteCnpjs)} · {textoDePessoas(plano.limitePessoas)}
              </p>
              <ul className="list-disc pl-5 text-texto-suave">
                {plano.recursos.map((recurso) => (
                  <li key={recurso}>{recurso}</li>
                ))}
              </ul>

              <div className="mt-auto pt-2">
                {!souDono ? null : semPreco ? (
                  <p className="text-sm text-texto-fraco">
                    Ainda não dá para assinar este plano: o preço está em definição.
                  </p>
                ) : semAssinatura ? (
                  <Botao
                    variante={plano.recomendado ? "primario" : "secundario"}
                    carregando={ocupado}
                    disabled={assinar.isPending}
                    onClick={() => assinarPlano(plano)}
                    aria-label={`Assinar o plano ${plano.nome}`}
                  >
                    Assinar
                  </Botao>
                ) : ehAtual ? (
                  <Botao variante="secundario" disabled>
                    Plano atual
                  </Botao>
                ) : (
                  <Botao
                    variante="secundario"
                    onClick={() => {
                      trocar.reset();
                      setTrocando(plano);
                    }}
                  >
                    Mudar para {plano.nome}
                  </Botao>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {trocando && (
        <Aviso tom="atencao" titulo={`Mudar para o plano ${trocando.nome}?`}>
          <p>
            {ehSubida(planos, atual.codigo, trocando.codigo)
              ? "Os novos limites valem agora e o valor novo entra na próxima fatura."
              : "Só é aceito se o seu uso couber nos limites do novo plano. A mudança vale a partir do próximo ciclo."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Botao carregando={trocar.isPending} onClick={() => confirmarTroca(trocando)}>
              Sim, mudar
            </Botao>
            <Botao variante="secundario" onClick={() => setTrocando(null)}>
              Não
            </Botao>
          </div>
          {trocar.isError && (
            <p role="alert" className="mt-2 font-semibold">
              {mensagemDaTroca(trocar.error, trocando, uso)}
            </p>
          )}
        </Aviso>
      )}
    </section>
  );
}
