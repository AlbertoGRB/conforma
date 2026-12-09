import {
  VALIDADE_DO_RASCUNHO_HORAS,
  competenciaDoInstante,
  dadosValidos,
  montarDados,
  nomeDoClienteNoRelatorio,
  pedidoDoRecado,
  recadoComDadoPessoal,
  valoresDoRecado,
  type DadosDoRelatorio,
  type FonteLida,
  type OrigemDoRecado,
} from "@conforma/dominio/relatorio";
import type { z } from "zod";
import type {
  RelatorioDetalhe,
  RelatorioResumo,
  UrlDoRelatorio,
  criarRelatorioEntrada,
  listarRelatoriosConsulta,
} from "@/shared/contratos/v1-relatorio";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { redigirComGuardas } from "../redacao";
import { dependenciasDoRelatorio } from "./dependencias";
import { RecusaDoBanco, type LinhaDoRelatorio } from "./portas";

const MENSAGENS: Record<string, string> = {
  SEM_NOTAS_CONFERIDAS: "Este cliente ainda não tem nota conferida na competência.",
  ANALISE_EM_ANDAMENTO: "A análise das notas ainda está em andamento. Tente de novo daqui a pouco.",
  COMPETENCIA_FUTURA: "A competência ainda não começou.",
  CLIENTE_INATIVO: "O cliente está pausado ou arquivado.",
  RASCUNHO_VENCIDO: "O rascunho passou de 24 horas. Apague e crie de novo.",
  RECADO_COM_DADO_PESSOAL: "O recado não pode ter CPF, e-mail nem telefone.",
  SITUACAO_INVALIDA: "O relatório não está numa situação que permita isso.",
};

function regra(codigo: string, detalhe?: number): ErroDeRota {
  return new ErroDeRota("REGRA_DE_NEGOCIO", MENSAGENS[codigo] ?? "Operação não permitida.", [
    { campo: detalhe === undefined ? "relatorio" : String(detalhe), codigo },
  ]);
}

/** Traduz a recusa das funções do banco para o envelope; qualquer outra falha segue como veio. */
async function traduzindo<T>(corpo: () => Promise<T>): Promise<T> {
  try {
    return await corpo();
  } catch (erro) {
    if (erro instanceof RecusaDoBanco) {
      if (erro.motivo === "conta_suspensa") {
        throw new ErroDeRota("REGRA_DE_NEGOCIO", "A conta está em modo só leitura.", [
          { campo: "conta", codigo: "CONTA_SUSPENSA" },
        ]);
      }
      throw regra(erro.motivo.toUpperCase());
    }
    throw erro;
  }
}

function venceEm(l: LinhaDoRelatorio): string {
  const base = new Date(l.criadoEm);
  if (l.situacao === "pronto" && l.geradoEm) {
    const d = new Date(l.geradoEm);
    d.setUTCMonth(d.getUTCMonth() + 12);
    return d.toISOString();
  }
  const horas = l.situacao === "rascunho" ? VALIDADE_DO_RASCUNHO_HORAS : 24 * 7;
  return new Date(base.getTime() + horas * 3600_000).toISOString();
}

function paraResumo(l: LinhaDoRelatorio, clienteNome: string | null): RelatorioResumo {
  return {
    id: l.id,
    clienteId: l.clienteId,
    clienteNome,
    competencia: l.competencia,
    linguagem: l.linguagem,
    secoes: l.secoes,
    situacao: l.situacao,
    motivoFalha: l.motivoFalha as RelatorioResumo["motivoFalha"],
    recadoOrigem: l.recadoOrigem,
    tamanhoBytes: l.tamanhoBytes,
    paginas: l.paginas,
    criadoEm: l.criadoEm,
    geradoEm: l.geradoEm,
    venceEm: venceEm(l),
  };
}

function paraDetalhe(l: LinhaDoRelatorio, brutos: unknown): RelatorioDetalhe {
  const dados: DadosDoRelatorio = dadosValidos(brutos);
  return {
    ...paraResumo(l, dados.cliente.nome),
    dados,
    recado: l.recado,
    avisos: dados.avisos,
  };
}

function competenciaAnterior(c: string): string {
  const [ano, mes] = c.split("-").map(Number) as [number, number];
  return mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, "0")}`;
}

async function detalheOuErro(id: string): Promise<RelatorioDetalhe> {
  const r = await (await dependenciasDoRelatorio()).repositorio.detalhe(id);
  if (!r) throw new ErroDeRota("NAO_ENCONTRADO", "Relatório não encontrado.");
  return paraDetalhe(r.linha, r.dados);
}

export async function criarRelatorio(
  ctx: Contexto,
  entrada: z.output<typeof criarRelatorioEntrada>,
): Promise<{ relatorio: RelatorioDetalhe; criado: boolean }> {
  const d = await dependencias();
  const r = await dependenciasDoRelatorio();

  const cliente = await d.clientes.obter(ctx.escritorioId, entrada.clienteId);
  if (!cliente) throw new ErroDeRota("NAO_ENCONTRADO", "Cliente não encontrado.");
  if (cliente.situacao !== "ativo") throw regra("CLIENTE_INATIVO");

  // Já existe rascunho ou geração em andamento: devolve sem ler a 004 nem chamar a IA.
  const jaExiste = await r.repositorio.existente(
    entrada.clienteId,
    entrada.competencia,
    entrada.linguagem,
  );
  if (jaExiste) return { relatorio: await detalheOuErro(jaExiste), criado: false };

  const agora = d.agora().toISOString();
  if (entrada.competencia > competenciaDoInstante(agora)) throw regra("COMPETENCIA_FUTURA");

  const atual = await r.fonte.placar(ctx, entrada.clienteId, entrada.competencia);
  if (atual.placar.semAnalise > 0) throw regra("ANALISE_EM_ANDAMENTO", atual.placar.semAnalise);
  if (atual.placar.conformidadeBp === null) throw regra("SEM_NOTAS_CONFERIDAS");

  const comPendencias = entrada.secoes.includes("pendencias");
  const comAnexo = entrada.secoes.includes("anexo_de_notas");
  const [anterior, causas, faltando, notas, catalogo, escritorio] = await Promise.all([
    r.fonte
      .placar(ctx, entrada.clienteId, competenciaAnterior(entrada.competencia))
      .catch(() => null),
    comPendencias ? r.fonte.causasAbertas(ctx, entrada.clienteId, entrada.competencia) : [],
    comPendencias ? r.fonte.faltando(ctx, entrada.clienteId) : [],
    comAnexo
      ? r.fonte.notasComPendencia(ctx, entrada.clienteId, entrada.competencia, 200)
      : { itens: [], total: 0 },
    r.fonte.catalogo(ctx),
    d.escritorios.obter(ctx.escritorioId),
  ]);
  if (!escritorio) throw new ErroDeRota("NAO_ENCONTRADO", "Escritório não encontrado.");

  const lida: FonteLida = {
    placar: atual.placar,
    anterior: anterior
      ? {
          competencia: competenciaAnterior(entrada.competencia),
          conformidadeBp: anterior.placar.conformidadeBp,
        }
      : null,
    causas,
    faltando: faltando
      .filter((f) => f.situacao === "aberta")
      .map((f) => ({
        tipo: f.tipo,
        modelo: f.modelo,
        serie: f.serie,
        numeroDe: f.numeroDe,
        numeroAte: f.numeroAte,
        competencia: f.competencia,
      })),
    notas: {
      total: notas.total,
      itens: notas.itens.map((n) => ({
        modelo: n.modelo,
        numero: n.numero,
        serie: n.serie,
        emitidaEm: n.emitidaEm,
        piorSeveridade: n.piorSeveridade,
      })),
    },
    versaoRegras: catalogo.versaoRegras,
    versaoMotor: atual.versoesDoMotor[0]?.versaoApp ?? null,
  };
  const montado = montarDados(lida, {
    agora,
    competencia: entrada.competencia,
    linguagem: entrada.linguagem,
    secoes: entrada.secoes,
    escritorio: {
      nome: escritorio.nomeFantasia ?? escritorio.nome,
      corMarca: escritorio.corMarca,
      logoCaminho: escritorio.logoCaminho,
    },
    cliente: {
      razaoSocial: cliente.razaoSocial,
      nomeFantasia: cliente.nomeFantasia,
      regime: cliente.regime ?? "regular",
      cnpj: cliente.cnpj,
    },
    recado: null,
  });
  if ("recusa" in montado) throw regra(montado.recusa, montado.detalhe);

  // Uma chamada só à 017; ela nunca falha por causa da IA e cai no texto de reserva.
  const texto = await redigirComGuardas(
    pedidoDoRecado(montado),
    valoresDoRecado(montado),
    ctx.escritorioId,
  );
  const origem: OrigemDoRecado = texto.origem;
  const dados = dadosValidos({ ...montado, recado: { texto: texto.texto, origem } });

  const criado = await traduzindo(() =>
    r.repositorio.criar({
      clienteId: entrada.clienteId,
      competencia: entrada.competencia,
      linguagem: entrada.linguagem,
      secoes: entrada.secoes,
      dados,
      recado: texto.texto,
      recadoOrigem: origem,
      versaoRegras: catalogo.versaoRegras,
    }),
  );
  if (!criado) throw new ErroDeRota("NAO_ENCONTRADO", "Cliente não encontrado.");
  return { relatorio: await detalheOuErro(criado.id), criado: criado.criado };
}

export async function editarRecado(id: string, recado: string): Promise<RelatorioDetalhe> {
  if (recadoComDadoPessoal(recado)) throw regra("RECADO_COM_DADO_PESSOAL");
  const r = await dependenciasDoRelatorio();
  const achou = await traduzindo(() => r.repositorio.editarRecado(id, recado.trim()));
  if (!achou) throw new ErroDeRota("NAO_ENCONTRADO", "Relatório não encontrado.");
  return detalheOuErro(id);
}

export async function gerarRelatorio(id: string): Promise<RelatorioResumo> {
  const r = await dependenciasDoRelatorio();
  const situacao = await traduzindo(() => r.repositorio.pedirGeracao(id, crypto.randomUUID()));
  if (!situacao) throw new ErroDeRota("NAO_ENCONTRADO", "Relatório não encontrado.");
  const d = await detalheOuErro(id);
  return paraResumo(d, d.clienteNome);
}

export async function obterRelatorio(id: string): Promise<RelatorioDetalhe> {
  return detalheOuErro(id);
}

export async function listarRelatorios(
  ctx: Contexto,
  consulta: z.output<typeof listarRelatoriosConsulta>,
): Promise<{ itens: RelatorioResumo[]; total: number }> {
  const d = await dependencias();
  const r = await dependenciasDoRelatorio();
  const { itens, total } = await r.repositorio.listar(consulta);
  const ids = [...new Set(itens.map((i) => i.clienteId))];
  const nomes = new Map<string, string | null>();
  await Promise.all(
    ids.map(async (id) => {
      const c = await d.clientes.obter(ctx.escritorioId, id);
      nomes.set(
        id,
        c
          ? nomeDoClienteNoRelatorio({
              razaoSocial: c.razaoSocial,
              nomeFantasia: c.nomeFantasia,
              regime: c.regime ?? "regular",
              cnpj: c.cnpj,
            }).nome
          : null,
      );
    }),
  );
  return { itens: itens.map((l) => paraResumo(l, nomes.get(l.clienteId) ?? null)), total };
}

/** A trilha vem antes da URL: `caminho_do_relatorio` grava `relatorio.baixado` e só então se assina. */
export async function urlDoPdf(id: string): Promise<UrlDoRelatorio> {
  const r = await dependenciasDoRelatorio();
  const detalhe = await detalheOuErro(id);
  const caminho = await traduzindo(() => r.repositorio.caminhoParaBaixar(id));
  if (!caminho) throw new ErroDeRota("NAO_ENCONTRADO", "Relatório não encontrado.");
  const url = await r.armazenamento.urlAssinada(caminho, 60);
  return {
    url,
    expiraEm: new Date(Date.now() + 60_000).toISOString(),
    nomeDoArquivo: `relatorio-${detalhe.dados.cliente.cnpj}-${detalhe.competencia}.pdf`,
  };
}

export async function apagarRelatorio(id: string): Promise<{ apagado: true }> {
  const r = await dependenciasDoRelatorio();
  const caminho = await traduzindo(() => r.repositorio.apagar(id));
  if (caminho === null) throw new ErroDeRota("NAO_ENCONTRADO", "Relatório não encontrado.");
  if (caminho) await r.armazenamento.apagar(caminho);
  return { apagado: true };
}
