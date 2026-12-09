import {
  ATIVIDADES_SIMPLES,
  CATALOGO,
  CATALOGO_DE_MOTIVOS,
  CODIGOS_DE_PENDENCIA,
  MOTIVOS_NAO_APURADO,
  VERSAO_REGRAS,
  deCentavos,
  descrever,
  somar,
} from "@conforma/dominio/analise";
import type { ItemComparado, MotivoParaIgnorar } from "@conforma/dominio/analise";
import { mascararChave } from "@conforma/dominio/nota";
import { podeEscrever } from "@conforma/dominio/plano";
import type { SituacaoConta } from "@conforma/dominio/plano";
import type { z } from "zod";
import type {
  AnaliseDaNota,
  Causa,
  CatalogoDaAnalise,
  NotaAnalisada,
  NotaFaltando,
  Pendencia,
  Placar,
  ResultadoDaBaixa,
  ResumoDoCliente,
  SimplesDoCliente,
  buscarNotaEntrada,
  clientesDoResumoConsulta,
  listarCausasConsulta,
  ignorarFaltandoEntrada,
  listarFaltandoConsulta,
  listarNotasConsulta,
  listarPendenciasDaCausaConsulta,
  placarDoClienteConsulta,
  reanalisarEntrada,
  resumoConsulta,
  salvarSimplesEntrada,
} from "@/shared/contratos/v1-analise";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { lista, paginar } from "../respostas";
import { dependenciasDaAnalise } from "./dependencias";
import type {
  AcaoDeBaixa,
  DetalheDaAnalise,
  LinhaDaCausa,
  LinhaDaNota,
  LinhaDaPendencia,
  LinhaDeNotaFaltando,
  LinhaDoPlacar,
} from "./portas";

const naoEncontrado = () => new ErroDeRota("NAO_ENCONTRADO", "Não encontrado.");
const recusa = (mensagem: string, campo: string, codigo: string) =>
  new ErroDeRota("REGRA_DE_NEGOCIO", mensagem, [{ campo, codigo }]);

const primeiroDia = (competencia: string | undefined) =>
  competencia ? `${competencia}-01` : undefined;
const responsavel = (ctx: Contexto, valor: string | undefined) =>
  valor === "eu" ? ctx.usuarioId : valor;
const decimal = (v: number | string | null | undefined) =>
  v === null || v === undefined ? null : String(v);
const reais = (centavos: number | string | null | undefined) =>
  centavos === null || centavos === undefined ? null : deCentavos(BigInt(centavos));
const soNaoZero = (centavos: number | string | null | undefined) =>
  centavos === null || centavos === undefined || BigInt(centavos) === 0n ? null : reais(centavos);

/* ---------- Catálogo ---------- */

export function catalogo(): CatalogoDaAnalise {
  return {
    pendencias: CODIGOS_DE_PENDENCIA.map((codigo) => ({
      codigo,
      titulo: CATALOGO[codigo].titulo,
      severidade: CATALOGO[codigo].severidade,
      campos: CATALOGO[codigo].campos,
    })),
    motivos: MOTIVOS_NAO_APURADO.map((motivo) => ({
      motivo,
      titulo: CATALOGO_DE_MOTIVOS[motivo].titulo,
      oQueFazer: CATALOGO_DE_MOTIVOS[motivo].oQueFazer,
    })),
    atividadesSimples: ATIVIDADES_SIMPLES.map((a) => ({ cAtivSN: a.cAtivSN, nome: a.nome })),
    versaoRegras: VERSAO_REGRAS,
  };
}

/* ---------- Placar ---------- */

const soma = (linhas: LinhaDoPlacar[], campo: (l: LinhaDoPlacar) => number) =>
  linhas.reduce((total, l) => total + campo(l), 0);

function paraPlacar(linhas: LinhaDoPlacar[], competencia: string | null): Placar {
  const conferidas = soma(linhas, (l) => l.notas_conferidas);
  const conformes = soma(linhas, (l) => l.conformes);
  const centavos = linhas.reduce((t, l) => t + BigInt(l.valor_em_jogo_centavos ?? 0), 0n);
  const centavos2027 = linhas.reduce((t, l) => t + BigInt(l.valor_em_jogo_2027_centavos ?? 0), 0n);
  return {
    competencia,
    notasConferidas: conferidas,
    conformes,
    comProblema: soma(linhas, (l) => l.com_problema),
    conformidadeBp: conferidas === 0 ? null : Math.round((conformes * 10000) / conferidas),
    abertas: soma(linhas, (l) => l.abertas),
    corrigidas: soma(linhas, (l) => l.corrigidas),
    ignoradas: soma(linhas, (l) => l.ignoradas),
    porSeveridade: {
      bloqueia: {
        apontadas: soma(linhas, (l) => l.bloqueia_apontadas),
        abertas: soma(linhas, (l) => l.bloqueia_abertas),
      },
      corrigir: {
        apontadas: soma(linhas, (l) => l.corrigir_apontadas),
        abertas: soma(linhas, (l) => l.corrigir_abertas),
      },
      revisar: {
        apontadas: soma(linhas, (l) => l.revisar_apontadas),
        abertas: soma(linhas, (l) => l.revisar_abertas),
      },
    },
    causasAbertas: soma(linhas, (l) => l.causas_abertas),
    naoApuradas: soma(linhas, (l) => l.nao_apuradas),
    simuladas: soma(linhas, (l) => l.simuladas),
    foraDaReforma: soma(linhas, (l) => l.fora_da_reforma),
    semAnalise: soma(linhas, (l) => l.sem_analise),
    notasFaltando: soma(linhas, (l) => l.notas_faltando),
    valorEmJogo: deCentavos(centavos),
    valorEmJogo2027: centavos2027 === 0n ? null : deCentavos(centavos2027),
    valorConferido: somar(linhas.map((l) => String(l.valor_conferido))),
    avaliacao: {
      corrigidas: soma(linhas, (l) => l.avaliacao_corrigidas),
      ignoradasPorDiscordancia: soma(linhas, (l) => l.avaliacao_discordancia),
      abertas: soma(linhas, (l) => l.avaliacao_abertas),
    },
  };
}

const paraResumoDoCliente = (l: LinhaDoPlacar, competencia: string | null): ResumoDoCliente => ({
  clienteId: l.cliente_id,
  clienteNome: l.cliente_nome,
  responsavelId: l.responsavel_id,
  placar: paraPlacar([l], competencia),
  // Nas listas fica vazio; o placar de um cliente preenche (a 007 mostra a versão).
  versoesDoMotor: [],
});

export async function resumo(ctx: Contexto, c: z.output<typeof resumoConsulta>) {
  const { repositorio } = await dependenciasDaAnalise();
  const linhas = await repositorio.placar({
    competencia: primeiroDia(c.competencia),
    responsavelId: responsavel(ctx, c.responsavelId),
  });
  return { competencia: c.competencia ?? null, geral: paraPlacar(linhas, c.competencia ?? null) };
}

const ORDENS_DOS_CLIENTES: Record<
  z.output<typeof clientesDoResumoConsulta>["ordem"],
  (a: ResumoDoCliente, b: ResumoDoCliente) => number
> = {
  conformidade: (a, b) => (a.placar.conformidadeBp ?? 10001) - (b.placar.conformidadeBp ?? 10001),
  abertas: (a, b) => b.placar.abertas - a.placar.abertas,
  valor: (a, b) => Number(b.placar.valorEmJogo) - Number(a.placar.valorEmJogo),
  nome: (a, b) => a.clienteNome.localeCompare(b.clienteNome, "pt-BR"),
};

export async function clientesDoResumo(
  ctx: Contexto,
  c: z.output<typeof clientesDoResumoConsulta>,
) {
  const { repositorio } = await dependenciasDaAnalise();
  const linhas = await repositorio.placar({
    competencia: primeiroDia(c.competencia),
    responsavelId: responsavel(ctx, c.responsavelId),
  });
  const todos = linhas
    .map((l) => paraResumoDoCliente(l, c.competencia ?? null))
    .sort(
      (a, b) =>
        ORDENS_DOS_CLIENTES[c.ordem](a, b) || a.clienteNome.localeCompare(b.clienteNome, "pt-BR"),
    );
  const inicio = (c.pagina - 1) * c.porPagina;
  return lista(
    todos.slice(inicio, inicio + c.porPagina),
    paginar(todos.length, c.pagina, c.porPagina),
  );
}

export async function placarDoCliente(
  _ctx: Contexto,
  clienteId: string,
  c: z.output<typeof placarDoClienteConsulta>,
): Promise<ResumoDoCliente> {
  const { repositorio } = await dependenciasDaAnalise();
  const linhas = await repositorio.placar({ competencia: primeiroDia(c.competencia), clienteId });
  const linha = linhas[0];
  if (!linha) throw naoEncontrado();
  const versoesDoMotor = await repositorio.versoesDoMotor(clienteId, primeiroDia(c.competencia));
  return { ...paraResumoDoCliente(linha, c.competencia ?? null), versoesDoMotor };
}

/* ---------- Causas e pendências ---------- */

type PendenciaBase = Pick<LinhaDaPendencia, "codigo" | "declarado" | "motor" | "unidade" | "dados">;
const descricaoDe = (p: PendenciaBase) =>
  descrever({
    codigo: p.codigo,
    declarado: decimal(p.declarado),
    motor: decimal(p.motor),
    unidade: p.unidade,
    dados: p.dados ?? {},
  });

function paraCausa(l: LinhaDaCausa): Causa {
  return {
    id: l.id,
    clienteId: l.clienteId,
    clienteNome: l.clienteNome,
    codigo: l.codigo,
    severidade: l.severidade,
    simulado: l.simulado,
    situacao: l.situacao,
    motivoParaIgnorar: l.motivoParaIgnorar,
    exemplo: descricaoDe({
      codigo: l.codigo,
      declarado: l.exemplo?.declarado ?? null,
      motor: l.exemplo?.motor ?? null,
      unidade: l.exemplo?.unidade ?? null,
      dados: l.exemplo?.dados ?? {},
    }),
    notasAbertas: l.notasAbertas,
    notasTotal: l.notasTotal,
    pendenciasAbertas: l.pendenciasAbertas,
    pendenciasTotal: l.pendenciasTotal,
    valorEmJogo: soNaoZero(l.valorEmJogoCentavos),
    valorEmJogo2027: soNaoZero(l.valorEmJogo2027Centavos),
    primeiraEmissao: String(l.primeiraEmissao).slice(0, 10),
    ultimaEmissao: String(l.ultimaEmissao).slice(0, 10),
    baixadaEm: l.baixadaEm,
    baixadaPor: l.baixadaPor,
  };
}

function paraPendencia(l: LinhaDaPendencia, nota?: LinhaDaPendencia["nota"]): Pendencia {
  const dono = l.nota ?? nota;
  if (!dono) throw new Error("pendência sem nota");
  return {
    id: l.id,
    causaId: l.causaId,
    notaId: l.notaId,
    clienteId: l.clienteId,
    nota: {
      id: dono.id,
      numero: dono.numero,
      modelo: dono.modelo,
      serie: dono.serie,
      emitidaEm: dono.emitidaEm,
    },
    codigo: l.codigo,
    severidade: l.severidade,
    item: l.item,
    campo: l.campo,
    situacao: l.situacao,
    motivoParaIgnorar: l.motivoParaIgnorar,
    simulado: l.simulado,
    declarado: decimal(l.declarado),
    motor: decimal(l.motor),
    unidade: l.unidade,
    impacto: reais(l.impactoCentavos),
    impacto2027: reais(l.impacto2027Centavos),
    dados: l.dados ?? {},
    descricao: descricaoDe(l),
    detectadaEm: l.detectadaEm,
    baixadaEm: l.baixadaEm,
    baixadaPor: l.baixadaPor,
  };
}

export async function listarCausas(ctx: Contexto, c: z.output<typeof listarCausasConsulta>) {
  const { repositorio } = await dependenciasDaAnalise();
  const r = await repositorio.causas({
    situacao: c.situacao,
    severidade: c.severidade,
    codigo: c.codigo,
    clienteId: c.clienteId,
    responsavelId: responsavel(ctx, c.responsavelId),
    competencia: primeiroDia(c.competencia),
    simulado: c.simulado === undefined ? undefined : c.simulado === "sim",
    ordem: c.ordem,
    pagina: c.pagina,
    porPagina: c.porPagina,
  });
  return lista(r.itens.map(paraCausa), paginar(r.total, c.pagina, c.porPagina));
}

export async function obterCausa(_ctx: Contexto, id: string): Promise<Causa> {
  const { repositorio } = await dependenciasDaAnalise();
  const r = await repositorio.causas({ id, ordem: "severidade", pagina: 1, porPagina: 1 });
  const linha = r.itens[0];
  if (!linha) throw naoEncontrado();
  return paraCausa(linha);
}

export async function pendenciasDaCausa(
  _ctx: Contexto,
  id: string,
  c: z.output<typeof listarPendenciasDaCausaConsulta>,
) {
  const { repositorio } = await dependenciasDaAnalise();
  const r = await repositorio.pendenciasDaCausa(id, c);
  if (r.total === 0 && c.pagina === 1) {
    // causa de outro escritório e causa sem pendência são indistinguíveis aqui: confere a causa
    await obterCausa(_ctx, id);
  }
  return lista(
    r.itens.map((l) => paraPendencia(l)),
    paginar(r.total, c.pagina, c.porPagina),
  );
}

/** `null` do banco é "não existe para você"; zero é "já estava assim". */
function resultadoDaBaixa(alteradas: number | null, acao: AcaoDeBaixa): ResultadoDaBaixa {
  if (alteradas === null) throw naoEncontrado();
  if (alteradas === 0) {
    throw acao === "reabrir"
      ? recusa("Não há nada para reabrir.", "situacao", "NADA_PARA_BAIXAR")
      : recusa("Já foi baixada.", "situacao", "JA_BAIXADA");
  }
  return { alteradas };
}

export async function baixarCausa(
  _ctx: Contexto,
  acao: AcaoDeBaixa,
  id: string,
  motivo: MotivoParaIgnorar | null,
) {
  const { repositorio } = await dependenciasDaAnalise();
  return resultadoDaBaixa(await repositorio.baixarCausa(acao, id, motivo), acao);
}

export async function baixarPendencia(
  _ctx: Contexto,
  acao: AcaoDeBaixa,
  id: string,
  motivo: MotivoParaIgnorar | null,
) {
  const { repositorio } = await dependenciasDaAnalise();
  return resultadoDaBaixa(await repositorio.baixarPendencia(acao, id, motivo), acao);
}

/* ---------- Notas ---------- */

function paraNota(l: LinhaDaNota): NotaAnalisada {
  return {
    id: l.id,
    clienteId: l.clienteId,
    clienteNome: l.clienteNome,
    modelo: l.modelo,
    numero: l.numero,
    serie: l.serie,
    chaveMascarada: mascararChave(l.chave),
    emitidaEm: l.emitidaEm,
    competencia: String(l.competencia).slice(0, 7),
    valorTotal: String(l.valorTotal),
    resultado: l.resultado as NotaAnalisada["resultado"],
    motivosNaoApurado: (l.motivosNaoApurado ?? []) as NotaAnalisada["motivosNaoApurado"],
    simulado: l.simulado ?? false,
    pendenciasAbertas: l.pendenciasAbertas ?? 0,
    piorSeveridade: l.piorSeveridade,
  };
}

export async function listarNotas(_ctx: Contexto, c: z.output<typeof listarNotasConsulta>) {
  const { repositorio } = await dependenciasDaAnalise();
  const r = await repositorio.notas({
    clienteId: c.clienteId,
    competencia: primeiroDia(c.competencia),
    resultado: c.resultado,
    motivo: c.motivo,
    modelo: c.modelo,
    numero: c.numero,
    comPendenciaAberta:
      c.comPendenciaAberta === undefined ? undefined : c.comPendenciaAberta === "sim",
    pagina: c.pagina,
    porPagina: c.porPagina,
  });
  return lista(r.itens.map(paraNota), paginar(r.total, c.pagina, c.porPagina));
}

/** A chave inteira só existe no corpo da requisição e aqui; nada dela vai para log. */
export async function buscarNota(
  _ctx: Contexto,
  entrada: z.output<typeof buscarNotaEntrada>,
): Promise<NotaAnalisada | null> {
  const { repositorio } = await dependenciasDaAnalise();
  const r = await repositorio.notas({ chave: entrada.chave, pagina: 1, porPagina: 1 });
  const linha = r.itens[0];
  return linha ? paraNota(linha) : null;
}

function totaisDoMotor(itens: ItemComparado[]) {
  const comMotor = itens.filter((i) => i.motor);
  if (comMotor.length === 0) return null;
  const de = (f: (i: ItemComparado) => string | null | undefined) => {
    const valores = comMotor.map(f);
    return valores.some((v) => v === null || v === undefined) ? null : somar(valores as string[]);
  };
  return {
    vBC: de((i) => i.motor?.baseCalculo),
    vIBS: de((i) => i.motor?.ibs?.valor),
    vCBS: de((i) => i.motor?.cbs?.valor),
  };
}

function esperaDaNota(d: DetalheDaAnalise): AnaliseDaNota["espera"] {
  if (d.analise) return null;
  if (d.nota.situacao !== "lida") return "nao_analisavel";
  if (d.nota.clienteSituacao !== "ativo") return "cliente_pausado";
  if (!podeEscrever(d.nota.contaSituacao as SituacaoConta)) return "conta_sem_acesso";
  return "na_fila";
}

export async function analiseDaNota(_ctx: Contexto, notaId: string): Promise<AnaliseDaNota> {
  const { repositorio } = await dependenciasDaAnalise();
  const d = await repositorio.detalhe(notaId);
  if (!d) throw naoEncontrado();
  const n = d.nota;
  const nota: AnaliseDaNota["nota"] = {
    id: n.id,
    clienteId: n.clienteId,
    clienteNome: n.clienteNome,
    modelo: n.modelo,
    numero: n.numero,
    serie: n.serie,
    chaveMascarada: mascararChave(n.chave),
    emitidaEm: n.emitidaEm,
    competencia: String(n.competencia).slice(0, 7),
    valorTotal: String(n.valorTotal),
    resultado: (d.atual?.resultado ?? "sem_analise") as NotaAnalisada["resultado"],
    motivosNaoApurado: (d.analise?.naoApurado ?? []).map(
      (x) => x.motivo,
    ) as NotaAnalisada["motivosNaoApurado"],
    simulado: d.atual?.simulado ?? false,
    pendenciasAbertas: d.atual?.pendenciasAbertas ?? 0,
    piorSeveridade: d.atual?.piorSeveridade ?? null,
    xmlDisponivel: n.xmlDisponivel,
    situacao: n.situacao,
  };
  const itens = (d.analise?.itens ?? []) as ItemComparado[];
  const a = d.analise;
  return {
    nota,
    espera: esperaDaNota(d),
    analise: a
      ? {
          id: a.id,
          resultado: a.resultado as never,
          simulado: a.simulado,
          criadaEm: a.criadaEm,
          versaoRegras: a.versaoRegras,
          versaoDoLeitor: a.versaoLeitor,
          motor: {
            regimeRegular: (a.versaoMotor?.regimeRegular ?? null) as never,
            simplesNacional: (a.versaoMotor?.simplesNacional ?? null) as never,
          },
          conferencias: a.conferencias as never,
          primeiraConclusiva: d.atual?.primeiraConclusiva ?? null,
        }
      : null,
    itens,
    totais: {
      declarado: {
        vBC: n.totais?.vBC ?? null,
        vIBS: n.totais?.vIBS ?? null,
        vCBS: n.totais?.vCBS ?? null,
      },
      motor: totaisDoMotor(itens),
    },
    pendencias: d.pendencias.map((p) =>
      paraPendencia(p, {
        id: n.id,
        numero: n.numero,
        modelo: n.modelo,
        serie: n.serie,
        emitidaEm: n.emitidaEm,
      }),
    ),
    naoApurado: (a?.naoApurado ?? []).map((x) => ({
      item: x.item,
      motivo: x.motivo as never,
      codigoDoMotor: x.codigoDoMotor,
      descricao:
        CATALOGO_DE_MOTIVOS[x.motivo as keyof typeof CATALOGO_DE_MOTIVOS]?.titulo ?? x.motivo,
    })),
    historico: d.historico.map((h) => ({
      analiseId: h.analiseId,
      criadaEm: h.criadaEm,
      resultado: h.resultado as never,
      motorApp: h.motorApp,
    })),
  };
}

/* ---------- Nota faltando ---------- */

const paraFaltando = (l: LinhaDeNotaFaltando): NotaFaltando => ({
  ...l,
  competencia: l.competencia ? String(l.competencia).slice(0, 7) : null,
  numeroDe: l.numeroDe,
  numeroAte: l.numeroAte,
});

export async function listarFaltando(_ctx: Contexto, c: z.output<typeof listarFaltandoConsulta>) {
  const { repositorio } = await dependenciasDaAnalise();
  const r = await repositorio.faltando(c);
  return lista(r.itens.map(paraFaltando), paginar(r.total, c.pagina, c.porPagina));
}

export async function ignorarFaltando(
  _ctx: Contexto,
  id: string,
  motivo: z.output<typeof ignorarFaltandoEntrada>["motivo"],
) {
  const { repositorio } = await dependenciasDaAnalise();
  const alteradas = await repositorio.ignorarFaltando(id, motivo);
  if (alteradas === null) throw naoEncontrado();
  const r = await repositorio.faltando({ id, pagina: 1, porPagina: 1 });
  const linha = r.itens[0];
  if (!linha) throw naoEncontrado();
  return paraFaltando(linha);
}

/* ---------- Simples e reanálise ---------- */

export async function lerSimples(_ctx: Contexto, clienteId: string): Promise<SimplesDoCliente> {
  const { repositorio } = await dependenciasDaAnalise();
  const s = await repositorio.lerSimples(clienteId);
  if (!s) throw naoEncontrado();
  return { clienteId, ...s };
}

export async function salvarSimples(
  ctx: Contexto,
  clienteId: string,
  entrada: z.output<typeof salvarSimplesEntrada>,
): Promise<SimplesDoCliente> {
  const { repositorio } = await dependenciasDaAnalise();
  if (entrada.cAtivSN !== null && !ATIVIDADES_SIMPLES.some((a) => a.cAtivSN === entrada.cAtivSN)) {
    throw new ErroDeRota("VALIDACAO", "Atividade fora da lista.", [
      { campo: "cAtivSN", codigo: "invalid_value" },
    ]);
  }
  const competencias = new Set(entrada.aliquotas.map((a) => a.competencia));
  if (competencias.size !== entrada.aliquotas.length) {
    throw new ErroDeRota("VALIDACAO", "Competência repetida.", [
      { campo: "aliquotas", codigo: "duplicada" },
    ]);
  }
  const salvou = await repositorio.salvarSimples(clienteId, entrada.cAtivSN, entrada.aliquotas);
  if (!salvou) throw naoEncontrado();
  return lerSimples(ctx, clienteId);
}

export async function reanalisar(
  _ctx: Contexto,
  entrada: z.output<typeof reanalisarEntrada>,
  idRequisicao: string,
) {
  const { repositorio } = await dependenciasDaAnalise();
  const enfileiradas = await repositorio.reanalisar(
    entrada.tipo === "nota"
      ? { notaId: entrada.notaId }
      : { clienteId: entrada.clienteId, competencia: primeiroDia(entrada.competencia) },
    idRequisicao,
  );
  if (enfileiradas === null) throw naoEncontrado();
  return { enfileiradas };
}
