"use client";

import { TONS, type Tom } from "@/shared/contratos/v1-ia";
import { useEu } from "@/features/sessao";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoMarcacao, CampoSelecao } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { useAtualizarConfigIa, useConfigIa } from "../hooks/use-ia";
import { percentualDoUso, tetoAtingido } from "../model/uso";

const ROTULO_DO_TOM: Record<Tom, string> = {
  formal: "Formal",
  proximo: "Próximo",
};

const numero = (n: number) => n.toLocaleString("pt-BR");

export function ConexaoIa() {
  const eu = useEu();
  const config = useConfigIa();
  const atualizar = useAtualizarConfigIa();

  if (config.isPending) return <Carregando texto="Carregando a IA…" />;
  if (config.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(config.error)}
        aoTentarDeNovo={() => config.refetch()}
      />
    );
  }

  const { ligada, tom, modelo, teto, usadoNoMes } = config.data;
  const souDono = eu.data?.papel === "dono";
  const atingiu = tetoAtingido(usadoNoMes, teto);
  const percentual = percentualDoUso(usadoNoMes, teto);

  return (
    <div className="flex flex-col gap-5">
      {atualizar.isError && <Aviso tom="erro">{mensagemParaPessoa(atualizar.error)}</Aviso>}

      <Bloco aria-labelledby="titulo-ia" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="titulo-ia" className="text-lg font-semibold">
            IA que escreve os textos
          </h2>
          <p className="text-texto-suave">
            A IA escreve o texto dos avisos, do resumo da manhã e do pedido de notas. Os números e
            os nomes são do Conforma, e você revê tudo antes de enviar.
          </p>
          <p className="text-texto-suave">
            A mesma opção liga o assistente do botão Ajuda, que explica a tela com o que ela mostra.
            Com a IA desligada, ele responde só com o manual.
          </p>
        </div>

        <CampoMarcacao
          rotulo="Usar a IA para redigir os textos"
          checked={ligada}
          disabled={!souDono || atualizar.isPending}
          onChange={(e) => atualizar.mutate({ ligada: e.target.checked })}
        />
        {!ligada && <Aviso>Com a IA desligada, todo texto sai no texto padrão do Conforma.</Aviso>}

        <CampoSelecao
          rotulo="Tom dos textos"
          value={tom}
          disabled={!souDono || atualizar.isPending}
          onChange={(e) => atualizar.mutate({ tom: e.target.value as Tom })}
          dica="Vale para a IA e também para o texto padrão."
        >
          {TONS.map((t) => (
            <option key={t} value={t}>
              {ROTULO_DO_TOM[t]}
            </option>
          ))}
        </CampoSelecao>
        {!souDono && (
          <p className="text-sm text-texto-fraco">
            Só quem é dono do escritório muda estas opções.
          </p>
        )}
        <p className="text-sm text-texto-fraco">Modelo em uso: {modelo}</p>
      </Bloco>

      <Bloco aria-labelledby="titulo-uso" className="flex flex-col gap-3">
        <h2 id="titulo-uso" className="text-lg font-semibold">
          Uso neste mês
        </h2>
        <label htmlFor="uso-da-ia" className="font-semibold">
          {numero(usadoNoMes)} de {numero(teto)} textos
        </label>
        <progress
          id="uso-da-ia"
          max={teto}
          value={Math.min(usadoNoMes, teto)}
          aria-valuetext={`${percentual}% do teto`}
          className="h-3 w-full accent-primaria"
        />
        {atingiu ? (
          <Aviso tom="atencao" titulo="O teto do mês foi atingido">
            Até o próximo mês, os textos saem no texto padrão.
          </Aviso>
        ) : (
          <p className="text-sm text-texto-fraco">
            Passando do teto, ou se a IA falhar, o texto padrão entra no lugar e aparece como
            &quot;texto padrão&quot;.
          </p>
        )}
      </Bloco>

      <Bloco aria-labelledby="titulo-privacidade" className="flex flex-col gap-4">
        <h2 id="titulo-privacidade" className="text-lg font-semibold">
          O que vai e o que não vai para a IA
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">A IA recebe</h3>
            <ul className="list-disc pl-5 text-texto-suave">
              <li>O código, o título e a orientação de cada pendência.</li>
              <li>
                O campo da nota e a descrição do produto ou do serviço, como está na nota. Se ela
                citar alguém, vai junto.
              </li>
              <li>O tom escolhido.</li>
              <li>
                No assistente do botão Ajuda: a pergunta, o manual da tela e um resumo do que ela
                mostra, com nomes e números trocados por marcadores.
              </li>
              <li>
                Marcadores no lugar de números e nomes, como {"{cliente}"} e {"{valor_1}"}.
              </li>
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">A IA nunca recebe</h3>
            <ul className="list-disc pl-5 text-texto-suave">
              <li>O XML das notas.</li>
              <li>CPF, CNPJ, e-mail e telefone.</li>
              <li>Nome de cliente, de contato, de responsável ou do escritório.</li>
              <li>Valores, datas e quantidades.</li>
            </ul>
          </div>
        </div>
        <p className="text-sm text-texto-fraco">
          O Conforma confere o pedido antes de enviar e recusa o texto da IA que traga número, nome
          ou marcador fora do combinado. Nesse caso, entra o texto padrão (no assistente, a resposta
          do manual).
        </p>
      </Bloco>
    </div>
  );
}
