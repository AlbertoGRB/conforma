"use client";

import Link from "next/link";
import { CATALOGO_DE_MOTIVOS } from "@conforma/dominio/analise";
import type { AnaliseDaNota } from "@/shared/contratos/v1-analise";
import { useAnaliseDaNota } from "@/features/analise";
import { useEu } from "@/features/sessao";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { enderecoDoAviso } from "@/shared/lib/enderecos";
import { formatarData, formatarDataHora } from "@/shared/lib/formatacao";
import { formatarReais } from "@/shared/lib/formatar-decimal";
import { Aviso } from "@/shared/ui/aviso";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro, EstadoVazio, SemPermissao } from "@/shared/ui/estados";
import { useBaixarXml, useDadosDaNota } from "../hooks/use-nota";
import {
  FRASE_DA_ESPERA,
  RESULTADO_DA_TELA,
  ROTULO_SEVERIDADE,
  rotuloDaNota,
} from "../model/rotulos";
import { ComparacaoDosItens } from "./comparacao-dos-itens";
import { DadosDaNotaBloco } from "./dados-da-nota";
import { PainelDoDanfse } from "./painel-do-danfse";
import { PendenciasDaNota } from "./pendencias-da-nota";
import { Selo } from "./selo";

function CabecalhoDaNota({
  analise,
  podeAgir,
  somenteLeitura,
  xmlApagadoEm,
}: {
  analise: AnaliseDaNota;
  podeAgir: boolean;
  somenteLeitura: boolean;
  xmlApagadoEm: string | null;
}) {
  const nota = analise.nota;
  const baixar = useBaixarXml(nota.id);
  const resultado = RESULTADO_DA_TELA[nota.resultado];
  const abertas = analise.pendencias.filter((p) => p.situacao === "aberta");
  const causaIds = [...new Set(abertas.map((p) => p.causaId))];
  const rotulo = rotuloDaNota(nota.modelo, nota.numero);

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Caminho" className="text-sm text-texto-suave">
        <Link href={`/clientes/${nota.clienteId}`} className="underline underline-offset-2">
          {nota.clienteNome}
        </Link>{" "}
        <span aria-hidden="true">›</span> {rotulo}
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[30px] leading-tight font-semibold">{rotulo}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Selo tom={resultado.tom} data-resultado={nota.resultado}>
              {resultado.rotulo}
            </Selo>
            {nota.simulado && <Selo tom="info">Simulado</Selo>}
            {nota.piorSeveridade && (
              <span className="text-sm text-texto-suave">
                {`Pior severidade: ${ROTULO_SEVERIDADE[nota.piorSeveridade].rotulo}`}
              </span>
            )}
          </div>
          <p className="text-texto-suave">{resultado.frase}</p>
          <p className="font-mono text-sm text-texto-fraco">Chave {nota.chaveMascarada}</p>
          {analise.analise && (
            <p className="text-sm text-texto-suave">
              {`Analisada em ${formatarDataHora(analise.analise.criadaEm)} · regras ${analise.analise.versaoRegras}`}
            </p>
          )}
        </div>
        {podeAgir && (
          <div className="flex flex-wrap gap-2.5">
            {nota.xmlDisponivel && (
              <Botao
                variante="secundario"
                carregando={baixar.isPending}
                onClick={() => baixar.mutate()}
              >
                Baixar XML
              </Botao>
            )}
            {causaIds.length > 0 && (
              <LinkBotao href={enderecoDoAviso(nota.clienteId, { causaIds, notaId: nota.id })}>
                Avisar o cliente
              </LinkBotao>
            )}
          </div>
        )}
      </div>
      {podeAgir && !nota.xmlDisponivel && (
        <p className="text-sm text-texto-suave">
          {xmlApagadoEm
            ? `O XML foi apagado em ${formatarData(xmlApagadoEm)}, pela retenção do escritório.`
            : "O XML desta nota não está disponível."}
        </p>
      )}
      {somenteLeitura && (
        <p className="text-sm text-texto-suave">
          Seu acesso é só para ver a nota e a análise. Para baixar o XML ou avisar o cliente, peça
          outro acesso a quem é dono do escritório.
        </p>
      )}
      {baixar.isError && <Aviso tom="erro">{mensagemParaPessoa(baixar.error)}</Aviso>}
    </div>
  );
}

function NaoApurado({ itens }: { itens: AnaliseDaNota["naoApurado"] }) {
  if (itens.length === 0) return null;
  return (
    <Bloco aria-labelledby="titulo-nao-apurado" className="flex flex-col gap-2">
      <h2 id="titulo-nao-apurado" className="text-xl font-semibold">
        O que o Conforma não conseguiu conferir
      </h2>
      <ul className="flex flex-col gap-3">
        {itens.map((n, i) => {
          const motivo = CATALOGO_DE_MOTIVOS[n.motivo];
          return (
            <li key={`${n.motivo}-${n.item ?? "nota"}-${i}`} className="flex flex-col gap-0.5">
              <span className="font-semibold">
                {motivo.titulo}
                {n.item !== null && ` (item ${n.item})`}
              </span>
              <span className="text-texto-suave">{motivo.oQueFazer}</span>
            </li>
          );
        })}
      </ul>
    </Bloco>
  );
}

function Historico({ historico }: { historico: AnaliseDaNota["historico"] }) {
  if (historico.length === 0) return null;
  return (
    <Bloco aria-labelledby="titulo-historico" className="flex flex-col gap-2">
      <h2 id="titulo-historico" className="text-xl font-semibold">
        Histórico das análises
      </h2>
      <ul className="flex flex-col gap-1 text-sm">
        {historico.map((h) => (
          <li key={h.analiseId}>
            {`${formatarDataHora(h.criadaEm)} · ${RESULTADO_DA_TELA[h.resultado].rotulo}`}
          </li>
        ))}
      </ul>
    </Bloco>
  );
}

export function DetalheDaNota({ id }: { id: string }) {
  const eu = useEu();
  const analise = useAnaliseDaNota(id);
  const dados = useDadosDaNota(id);

  if (analise.isPending) return <Carregando texto="Carregando a nota…" />;
  if (analise.isError) {
    const erro = analise.error;
    if (erro instanceof ErroDeApi && erro.codigo === "NAO_ENCONTRADO") {
      return (
        <EstadoVazio
          titulo="Não achamos essa nota"
          texto="Ela pode ser de outro escritório ou o link está errado."
          acao={<LinkBotao href="/clientes">Voltar para os clientes</LinkBotao>}
        />
      );
    }
    if (erro instanceof ErroDeApi && erro.codigo === "SEM_PERMISSAO") return <SemPermissao />;
    return (
      <EstadoErro mensagem={mensagemParaPessoa(erro)} aoTentarDeNovo={() => analise.refetch()} />
    );
  }

  const a = analise.data;
  const papel = eu.data?.papel;
  const podeAgir = papel === "dono" || papel === "analista";
  const resultado = a.nota.resultado;
  const vazioDiz =
    resultado === "conforme" && a.pendencias.length === 0 ? "Nenhuma pendência nesta nota." : null;

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoDaNota
        analise={a}
        podeAgir={podeAgir}
        somenteLeitura={papel === "leitura"}
        xmlApagadoEm={dados.data?.danfse.xmlApagadoEm ?? null}
      />

      <Bloco aria-label="Resumo da nota" className="grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-sm font-semibold text-texto-suave">Emissão</p>
          <p>{formatarData(a.nota.emitidaEm)}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-texto-suave">Valor da nota</p>
          <p>{formatarReais(a.nota.valorTotal)}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-texto-suave">Itens</p>
          <p>{a.itens.length}</p>
        </div>
      </Bloco>

      {a.espera !== null && <Aviso tom="info">{FRASE_DA_ESPERA[a.espera]}</Aviso>}
      {a.espera === null && a.analise === null && (
        <Aviso tom="info">Esta nota ainda não foi analisada.</Aviso>
      )}

      <PendenciasDaNota pendencias={a.pendencias} podeAgir={podeAgir} vazioDiz={vazioDiz} />
      <NaoApurado itens={a.naoApurado} />
      {a.analise && <ComparacaoDosItens itens={a.itens} totais={a.totais} dados={dados.data} />}

      {dados.isPending && <Carregando texto="Carregando os dados da nota…" />}
      {dados.isError && (
        <EstadoErro
          mensagem={`Não deu para carregar os dados da nota. ${mensagemParaPessoa(dados.error)}`}
          aoTentarDeNovo={() => dados.refetch()}
        />
      )}
      {dados.data && <DadosDaNotaBloco dados={dados.data} />}
      {dados.data && eu.data && (
        <PainelDoDanfse notaId={a.nota.id} danfse={dados.data.danfse} papel={papel} />
      )}

      <Historico historico={a.historico} />
      {a.analise && (
        <p className="text-sm text-texto-fraco">
          Recalculado com a Calculadora de Tributos publicada pela Receita Federal, regras{" "}
          {a.analise.versaoRegras}. O resultado não substitui a validação da SEFAZ.
        </p>
      )}
    </div>
  );
}
