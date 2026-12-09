import { cnpjValido, normalizarCnpj, regimeDoCadastro } from "@conforma/dominio/cnpj";
import { enquadramentoPadrao, regimeDoEnquadramento } from "@conforma/dominio/enquadramento";
import type { z } from "zod";
import type {
  Cliente,
  ConsultaCnpj,
  Contato,
  Enquadramento,
  Regime,
  atualizarClienteEntrada,
  atualizarContatoEntrada,
  contatoEntrada,
  criarClienteEntrada,
  listarClientesConsulta,
} from "@/shared/contratos/v1";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { CamposDoCliente, ClienteLinha, Contexto, ContatoLinha } from "../portas";
import { paginar } from "../respostas";
import { exigirQueCabeNoPlano } from "./limite-do-plano";

const naoEncontrado = (o: string) => new ErroDeRota("NAO_ENCONTRADO", `${o} não encontrado.`);

function exigirCnpjValido(texto: string): string {
  const cnpj = normalizarCnpj(texto);
  if (!cnpj || !cnpjValido(cnpj)) {
    throw new ErroDeRota("VALIDACAO", "O CNPJ informado não é válido.", [
      { campo: "cnpj", codigo: "cnpj_invalido" },
    ]);
  }
  return cnpj;
}

const regimeDe = (e: Enquadramento | null) => (e ? regimeDoEnquadramento(e) : null);

/** Só confere quando os dois vieram: quem manda um só deixa o outro ser derivado. */
function exigirCoerencia(
  regime: Regime | null | undefined,
  enquadramento: Enquadramento | null | undefined,
): void {
  if (regime === undefined || enquadramento === undefined) return;
  if (regime !== regimeDe(enquadramento)) {
    throw new ErroDeRota("VALIDACAO", "O regime não combina com o enquadramento.", [
      { campo: "enquadramento", codigo: "regime_incoerente" },
    ]);
  }
}

const paraCliente = (l: ClienteLinha, nomes: Map<string, string>): Cliente => ({
  id: l.id,
  cnpj: l.cnpj,
  razaoSocial: l.razaoSocial,
  nomeFantasia: l.nomeFantasia,
  regime: l.regime,
  enquadramento: l.enquadramento,
  uf: l.uf,
  municipioIbge: l.municipioIbge,
  situacaoCadastral: l.situacaoCadastral,
  situacao: l.situacao,
  responsavel:
    l.responsavelId && nomes.has(l.responsavelId)
      ? { usuarioId: l.responsavelId, nome: nomes.get(l.responsavelId)! }
      : null,
  origem: l.origem,
  criadoEm: l.criadoEm,
  atualizadoEm: l.atualizadoEm,
});

const paraContato = (l: ContatoLinha): Contato => ({ ...l });

async function comResponsavel(ctx: Contexto, linhas: ClienteLinha[]): Promise<Cliente[]> {
  const d = await dependencias();
  const ids = [...new Set(linhas.flatMap((l) => (l.responsavelId ? [l.responsavelId] : [])))];
  const nomes = await d.clientes.nomesDosMembros(ctx.escritorioId, ids);
  return linhas.map((l) => paraCliente(l, nomes));
}

export async function listarClientes(
  ctx: Contexto,
  consulta: z.output<typeof listarClientesConsulta>,
) {
  const d = await dependencias();
  const { itens, total } = await d.clientes.listar(ctx.escritorioId, consulta);
  return {
    clientes: await comResponsavel(ctx, itens),
    paginacao: paginar(total, consulta.pagina, consulta.porPagina),
  };
}

export async function criarCliente(
  ctx: Contexto,
  entrada: z.output<typeof criarClienteEntrada>,
): Promise<Cliente> {
  const d = await dependencias();
  const cnpj = exigirCnpjValido(entrada.cnpj);
  exigirCoerencia(entrada.regime, entrada.enquadramento);
  await exigirQueCabeNoPlano(ctx, "cnpj");
  const enquadramento =
    entrada.enquadramento ?? (entrada.regime ? enquadramentoPadrao(entrada.regime) : null);
  const criado = await d.clientes.criar(ctx.escritorioId, {
    cnpj,
    razaoSocial: entrada.razaoSocial,
    nomeFantasia: entrada.nomeFantasia ?? null,
    regime: regimeDe(enquadramento),
    enquadramento,
    uf: entrada.uf ?? null,
    municipioIbge: entrada.municipioIbge ?? null,
    situacaoCadastral: entrada.situacaoCadastral ?? null,
    responsavelId: entrada.responsavelId ?? null,
    origem: entrada.origem,
  });
  return (await comResponsavel(ctx, [criado]))[0]!;
}

export async function obterCliente(ctx: Contexto, id: string): Promise<Cliente> {
  const d = await dependencias();
  const linha = await d.clientes.obter(ctx.escritorioId, id);
  if (!linha) throw naoEncontrado("Cliente");
  return (await comResponsavel(ctx, [linha]))[0]!;
}

export async function atualizarCliente(
  ctx: Contexto,
  id: string,
  entrada: z.output<typeof atualizarClienteEntrada>,
): Promise<Cliente> {
  const d = await dependencias();
  exigirCoerencia(entrada.regime, entrada.enquadramento);
  const campos: CamposDoCliente = Object.fromEntries(
    Object.entries(entrada).filter(([, v]) => v !== undefined),
  );
  // Só o regime: o banco decide o enquadramento (mantém o detalhe se o regime não mudou).
  if (entrada.enquadramento !== undefined) campos.regime = regimeDe(entrada.enquadramento);
  // Pausado e arquivado não contam no plano; voltar a ativo ocupa uma vaga.
  if (entrada.situacao === "ativo") {
    const atual = await d.clientes.obter(ctx.escritorioId, id);
    if (atual && atual.situacao !== "ativo") await exigirQueCabeNoPlano(ctx, "cnpj");
  }
  const linha = await d.clientes.atualizar(ctx.escritorioId, id, campos);
  if (!linha) throw naoEncontrado("Cliente");
  return (await comResponsavel(ctx, [linha]))[0]!;
}

export async function excluirCliente(ctx: Contexto, id: string): Promise<void> {
  const d = await dependencias();
  if (!(await d.clientes.excluir(ctx.escritorioId, id))) throw naoEncontrado("Cliente");
}

/* ---------- Contatos ---------- */

async function exigirCliente(ctx: Contexto, clienteId: string): Promise<void> {
  const d = await dependencias();
  if (!(await d.clientes.obter(ctx.escritorioId, clienteId))) throw naoEncontrado("Cliente");
}

export async function listarContatos(ctx: Contexto, clienteId: string): Promise<Contato[]> {
  const d = await dependencias();
  await exigirCliente(ctx, clienteId);
  return (await d.contatos.listar(ctx.escritorioId, clienteId)).map(paraContato);
}

export async function criarContato(
  ctx: Contexto,
  clienteId: string,
  entrada: z.output<typeof contatoEntrada>,
): Promise<Contato> {
  const d = await dependencias();
  await exigirCliente(ctx, clienteId);
  const criado = await d.contatos.criar(ctx.escritorioId, clienteId, {
    nome: entrada.nome,
    cargo: entrada.cargo ?? null,
    telefone: entrada.telefone ?? null,
    email: entrada.email ?? null,
    canalPreferido: entrada.canalPreferido ?? null,
    recebeAvisos: entrada.recebeAvisos,
  });
  return paraContato(criado);
}

export async function atualizarContato(
  ctx: Contexto,
  clienteId: string,
  contatoId: string,
  entrada: z.output<typeof atualizarContatoEntrada>,
): Promise<Contato> {
  const d = await dependencias();
  const campos = Object.fromEntries(Object.entries(entrada).filter(([, v]) => v !== undefined));
  const linha = await d.contatos.atualizar(ctx.escritorioId, clienteId, contatoId, campos);
  if (!linha) throw naoEncontrado("Contato");
  return paraContato(linha);
}

export async function excluirContato(
  ctx: Contexto,
  clienteId: string,
  contatoId: string,
): Promise<void> {
  const d = await dependencias();
  if (!(await d.contatos.excluir(ctx.escritorioId, clienteId, contatoId))) {
    throw naoEncontrado("Contato");
  }
}

/* ---------- Consulta de CNPJ ---------- */

/** O dígito errado é recusado antes de qualquer consulta, no formato numérico e no alfanumérico. */
export async function consultarCnpj(textoDoCnpj: string): Promise<ConsultaCnpj> {
  const d = await dependencias();
  const cnpj = exigirCnpjValido(textoDoCnpj);
  const resultado = await d.cnpj.consultar(cnpj);
  if (resultado.situacao === "indisponivel") return { disponivel: false, empresa: null };
  if (resultado.situacao === "nao_achou") return { disponivel: true, empresa: null };
  const { simples, mei, ...resto } = resultado.dados;
  return { disponivel: true, empresa: { ...resto, regime: regimeDoCadastro({ simples, mei }) } };
}
