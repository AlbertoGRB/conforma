"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { formatarCnpj } from "@conforma/dominio/cnpj";
import { ROTULO_REGIME } from "@/shared/lib/rotulos";
import {
  competenciaDaUrl,
  competenciaPadrao,
  formatarConformidade,
  formatarReais,
  LinkDePonte,
  mesCurto,
  PONTES,
  quantasNotas,
  QuatroNumeros,
  rotuloDaCompetencia,
  SeletorDePeriodo,
  SeloDeSeveridade,
  SeloDoFechamento,
  textoDaCausa,
  textoDoErroDaAnalise,
  ultimasCompetencias,
  useCarteiraCompleta,
  useCausas,
  useResumo,
  useSerieDeConformidade,
} from "@/features/analise";
import { Aviso } from "@/shared/ui/aviso";
import { BarrasPorMes } from "@/shared/ui/barras-por-mes";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { Bloco, CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";

export function TelaDoPainel({ agora }: { agora?: Date }) {
  const roteador = useRouter();
  const caminho = usePathname();
  const parametros = useSearchParams();
  const hoje = useMemo(() => agora ?? new Date(), [agora]);
  const padrao = competenciaPadrao(hoje);
  const competencia = competenciaDaUrl(parametros.get("competencia"), padrao);
  const mudarCompetencia = (c: string) =>
    roteador.replace(c === padrao ? caminho : `${caminho}?competencia=${c}`, { scroll: false });
  const meses = useMemo(
    () => ultimasCompetencias(6, new Date(`${competencia}-15T12:00:00Z`)).reverse(),
    [competencia],
  );
  const anteriorDe = meses[meses.length - 2]!;

  const resumo = useResumo({ competencia }, { acompanharConferencia: true });
  const anterior = useResumo({ competencia: anteriorDe });
  const serie = useSerieDeConformidade(meses);
  const causas = useCausas({
    situacao: "aberta",
    ordem: "notas",
    competencia,
    pagina: 1,
    porPagina: 5,
  });
  const carteira = useCarteiraCompleta(competencia);

  const g = resumo.data?.geral;
  const clientesComBloqueio = carteira.clientes.filter(
    (c) => (c.resumo?.placar.porSeveridade.bloqueia.abertas ?? 0) > 0,
  ).length;
  const atencao = [...carteira.clientes]
    .filter((c) => (c.resumo?.placar.abertas ?? 0) > 0)
    .sort((a, b) => b.resumo!.placar.abertas - a.resumo!.placar.abertas)
    .slice(0, 5);

  if (carteira.isSuccess && carteira.clientes.length === 0) {
    return (
      <>
        <CabecalhoDePagina titulo="Painel" />
        <Bloco>
          <EstadoVazio
            titulo="Ainda não há clientes"
            texto="Cadastre o primeiro cliente e importe as notas para o Conforma conferir."
            acao={
              <div className="flex flex-wrap justify-center gap-2">
                <LinkBotao href="/clientes/novo">Adicionar cliente</LinkBotao>
                <LinkBotao href={PONTES.importar.caminho()} variante="secundario">
                  Importar notas
                </LinkBotao>
              </div>
            }
          />
        </Bloco>
      </>
    );
  }

  const avisos: { chave: string; texto: string; href: string }[] = [];
  if (g) {
    const bloqueiam = g.porSeveridade.bloqueia.abertas;
    if (bloqueiam > 0)
      avisos.push({
        chave: "bloqueia",
        texto: `${quantasNotas(bloqueiam)} ${bloqueiam === 1 ? "bloqueia" : "bloqueiam"}${
          carteira.isSuccess
            ? `, em ${clientesComBloqueio} ${clientesComBloqueio === 1 ? "cliente" : "clientes"}`
            : ""
        }`,
        href: "/pendencias?severidade=bloqueia",
      });
    if (g.notasFaltando > 0)
      avisos.push({
        chave: "faltando",
        texto: `${quantasNotas(g.notasFaltando)} faltando`,
        href: "/pendencias?aba=faltando",
      });
    if (g.naoApuradas > 0)
      avisos.push({
        chave: "conferir",
        texto: `${quantasNotas(g.naoApuradas)} para conferir à mão`,
        href: "/pendencias?aba=a-conferir",
      });
  }

  return (
    <>
      <CabecalhoDePagina
        titulo="Painel"
        descricao={`A saúde da carteira em ${rotuloDaCompetencia(competencia)}.`}
        acoes={
          <div className="flex flex-wrap items-end gap-2.5">
            <SeletorDePeriodo valor={competencia} aoMudar={mudarCompetencia} />
            <SeloDoFechamento competencia={competencia} aoMudar={mudarCompetencia} agora={hoje} />
            <Botao
              variante="secundario"
              onClick={() => document.dispatchEvent(new Event("conforma:buscar"))}
            >
              Buscar <kbd className="text-xs">Ctrl K</kbd>
            </Botao>
            <LinkDePonte ponte={PONTES.relatorios} args={[competencia]}>
              Relatórios
            </LinkDePonte>
            <LinkBotao href={PONTES.importar.caminho()}>Importar notas</LinkBotao>
          </div>
        }
      />

      {avisos.slice(0, 3).map((a) => (
        <Aviso key={a.chave} tom="atencao">
          <Link href={a.href}>{a.texto}</Link>
        </Aviso>
      ))}
      {g && g.semAnalise > 0 && (
        <Aviso tom="info">
          {g.semAnalise} notas esperam a conferência. A tela atualiza sozinha.
        </Aviso>
      )}

      <Bloco aria-label="Números do mês">
        {resumo.isPending ? (
          <Carregando texto="Carregando os números…" />
        ) : resumo.isError ? (
          <EstadoErro
            mensagem={textoDoErroDaAnalise(resumo.error)}
            aoTentarDeNovo={() => resumo.refetch()}
          />
        ) : (
          <QuatroNumeros
            atual={resumo.data.geral}
            anterior={anterior.data?.geral}
            competencia={competencia}
          />
        )}
      </Bloco>

      <Bloco aria-label="Conformidade mês a mês" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Conformidade mês a mês</h2>
        {serie.some((s) => s.isPending) ? (
          <Carregando texto="Carregando os meses…" />
        ) : serie.some((s) => s.isError) ? (
          <EstadoErro
            mensagem="Não conseguimos carregar os meses."
            aoTentarDeNovo={() => serie.forEach((s) => s.isError && void s.refetch())}
          />
        ) : (
          <BarrasPorMes
            rotulo="Conformidade dos últimos seis meses"
            barras={meses.map((m, i) => {
              const bp = serie[i]?.data?.conformidadeBp ?? null;
              return {
                rotulo: mesCurto(m),
                valorBp: bp,
                texto: formatarConformidade(bp),
                atual: m === competencia,
              };
            })}
          />
        )}
      </Bloco>

      <Bloco aria-label="Causas que mais pesam" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Causas que mais pesam</h2>
        {causas.isPending ? (
          <Carregando texto="Carregando as causas…" />
        ) : causas.isError ? (
          <EstadoErro
            mensagem={textoDoErroDaAnalise(causas.error)}
            aoTentarDeNovo={() => causas.refetch()}
          />
        ) : causas.data.dados.length === 0 ? (
          <p className="text-texto-suave">Nenhuma causa aberta neste período.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {causas.data.dados.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3">
                <SeloDeSeveridade severidade={c.severidade} />
                <span className="font-semibold">{c.exemplo.titulo}</span>
                <Link href={`/clientes/${c.clienteId}`}>{c.clienteNome}</Link>
                <span className="text-texto-suave">
                  {textoDaCausa(c.severidade, c.notasAbertas)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Link href="/pendencias">Ver todas as pendências</Link>
      </Bloco>

      <Bloco aria-label="Clientes que pedem atenção" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Clientes que pedem atenção</h2>
        {carteira.isPending ? (
          <Carregando texto="Carregando os clientes…" />
        ) : carteira.isError ? (
          <EstadoErro
            mensagem={textoDoErroDaAnalise(carteira.error)}
            aoTentarDeNovo={() => carteira.refetch()}
          />
        ) : atencao.length === 0 ? (
          <p className="text-texto-suave">Nenhum cliente com pendência aberta neste período.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {atencao.map(({ cliente: c, resumo: r }) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3">
                <Link href={`/clientes/${c.id}`} className="font-semibold">
                  {c.razaoSocial}
                </Link>
                <span className="font-mono text-sm text-texto-fraco">{formatarCnpj(c.cnpj)}</span>
                <span className="text-sm">
                  {c.regime ? ROTULO_REGIME[c.regime] : "Regime não informado"}
                </span>
                <span className="text-sm">
                  {r!.placar.notasConferidas} notas ·{" "}
                  {formatarConformidade(r!.placar.conformidadeBp)} ·{" "}
                  {formatarReais(r!.placar.valorEmJogo)}
                </span>
                {r!.placar.porSeveridade.bloqueia.abertas > 0 && (
                  <SeloDeSeveridade
                    severidade="bloqueia"
                    texto={`${r!.placar.porSeveridade.bloqueia.abertas} bloqueia`}
                  />
                )}
                {r!.placar.porSeveridade.corrigir.abertas > 0 && (
                  <SeloDeSeveridade
                    severidade="corrigir"
                    texto={`${r!.placar.porSeveridade.corrigir.abertas} corrigir`}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <Link href="/clientes">
          {carteira.isSuccess ? `Ver os ${carteira.clientes.length} clientes` : "Ver os clientes"}
        </Link>
      </Bloco>

      <details className="rounded-bloco border border-borda bg-superficie p-4">
        <summary className="min-h-11 cursor-pointer font-semibold">Como ler estes números</summary>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-texto-suave">
          <li>
            A conformidade é a da primeira análise de cada nota: corrigir depois não a melhora.
          </li>
          <li>&quot;Simulado&quot; quer dizer que a alíquota de 2027 usada é de referência.</li>
          <li>Notas fora da reforma e não apuradas não entram na conformidade.</li>
          <li>
            O valor em jogo soma só pendência com valor. Classificação e leiaute ficam &quot;não
            mensurados&quot;.
          </li>
        </ul>
      </details>
    </>
  );
}
