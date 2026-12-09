import { CATALOGO, type CodigoDePendencia } from "@conforma/dominio/analise";
import {
  assuntoDoAviso,
  conferirTextoDoAviso,
  montarPedidoDoAviso,
  rodapeDoAviso,
  type ItemParaOPedido,
} from "@conforma/dominio/aviso";
import { escolherCanal } from "@conforma/dominio/mensagem";
import { paginar } from "../respostas";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { redigirComGuardas } from "../redacao";
import type {
  Aviso,
  AvisoComTexto,
  DadosDaNota,
  ItemDoRascunho,
  RascunhoDoAviso,
} from "@/shared/contratos/v1-aviso";
import type {
  enviarAvisoEntrada,
  listarAvisosConsulta,
  rascunhoDoAvisoEntrada,
} from "@/shared/contratos/v1-aviso";
import type { z } from "zod";
import { dependenciasDoAviso } from "./dependencias";
import {
  RecusaDoAviso,
  type AvisoComTextoDoBanco,
  type AvisoDoBanco,
  type ContextoDoAviso,
  type ItemDaEntrada,
} from "./portas";

const ROTULO_DO_MODELO = { nfe: "NF-e", nfce: "NFC-e", nfse: "NFS-e" } as const;
const MOTIVOS_DE_REGRA = {
  CLIENTE_INATIVO: "O cliente está pausado ou arquivado.",
  CONTATO_NAO_RECEBE_AVISOS: "Este contato não recebe avisos.",
  CONTATO_SEM_CANAL: "O contato não tem telefone com WhatsApp conectado nem e-mail.",
  NADA_PARA_AVISAR: "Não há pendência aberta para avisar.",
  TEXTO_COM_DADO_PESSOAL: "O texto tem CPF, CNPJ ou chave de acesso. Tire antes de enviar.",
} as const;

const naoEncontrado = () => new ErroDeRota("NAO_ENCONTRADO", "Não encontrado.");
const recusar = (codigo: keyof typeof MOTIVOS_DE_REGRA, campo: string) =>
  new ErroDeRota("REGRA_DE_NEGOCIO", MOTIVOS_DE_REGRA[codigo], [{ campo, codigo }]);

/** "18204" vira "18.204"; o número da nota é texto e pode passar de 2^53. */
const agrupar = (numero: string) => numero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function tituloDoCodigo(codigo: string): string {
  return CATALOGO[codigo as CodigoDePendencia]?.titulo ?? codigo;
}

function comTitulos<T extends AvisoDoBanco>(aviso: T): Omit<T, "itens"> & Pick<Aviso, "itens"> {
  return {
    ...aviso,
    itens: aviso.itens.map((i) => ({
      causaId: i.causaId,
      codigo: i.codigo as CodigoDePendencia,
      titulo: tituloDoCodigo(i.codigo),
      notasTotal: i.notasTotal,
      escopo: i.escopo,
    })),
  };
}

function semTexto<T extends object>(aviso: T): Omit<T, "texto"> {
  const resto: Record<string, unknown> = { ...(aviso as Record<string, unknown>) };
  delete resto.texto;
  return resto as Omit<T, "texto">;
}

export async function dadosDaNota(ctx: Contexto, notaId: string): Promise<DadosDaNota> {
  const d = await dependenciasDoAviso();
  const dados = await d.repositorio.dadosDaNota(notaId);
  if (!dados) throw naoEncontrado();
  return dados;
}

export async function registrarCpfExibido(ctx: Contexto, notaId: string): Promise<void> {
  const d = await dependenciasDoAviso();
  if (!(await d.repositorio.registrarCpfExibido(notaId))) throw naoEncontrado();
}

type EntradaDoAviso = z.output<typeof rascunhoDoAvisoEntrada>;

const paraItens = (entrada: EntradaDoAviso): ItemDaEntrada[] =>
  entrada.itens.map((i) => ({ causaId: i.causaId, ...(i.notaIds ? { notaIds: i.notaIds } : {}) }));

/** As conferências de regra que o rascunho e o envio repetem: a tela não é confiável. */
async function conferirRegras(
  entrada: EntradaDoAviso,
): Promise<{ contexto: ContextoDoAviso; canal: "whatsapp" | "email" }> {
  const d = await dependenciasDoAviso();
  let contexto: ContextoDoAviso | null;
  try {
    contexto = await d.repositorio.contexto(
      entrada.clienteId,
      entrada.contatoId,
      paraItens(entrada),
    );
  } catch (erro) {
    if (erro instanceof RecusaDoAviso) throw recusaParaRota(erro);
    throw erro;
  }
  if (!contexto) throw naoEncontrado();
  if (contexto.cliente.situacao !== "ativo") throw recusar("CLIENTE_INATIVO", "clienteId");
  if (!contexto.contato.recebeAvisos) throw recusar("CONTATO_NAO_RECEBE_AVISOS", "contatoId");
  // `escolherCanal` só olha se há telefone e e-mail; o dado em si nunca sai do banco.
  const canal = escolherCanal(
    {
      telefone: contexto.contato.temTelefone ? "presente" : null,
      email: contexto.contato.temEmail ? "presente" : null,
      canalPreferido: contexto.contato.canalPreferido,
    },
    contexto.whatsapp.conectado ? "conectado" : "outro",
    entrada.canal,
  );
  if (!canal) throw recusar("CONTATO_SEM_CANAL", "contatoId");
  if (contexto.itens.some((i) => i.pendenciasAbertas === 0)) {
    throw recusar("NADA_PARA_AVISAR", "itens");
  }
  return { contexto, canal };
}

function recusaParaRota(erro: RecusaDoAviso): ErroDeRota {
  if (erro.codigo === "ITENS_INVALIDOS") {
    return new ErroDeRota("VALIDACAO", "Itens inválidos.", [
      { campo: "itens", codigo: "invalida" },
    ]);
  }
  return recusar(erro.codigo, "itens");
}

export async function rascunharAviso(
  ctx: Contexto,
  entrada: EntradaDoAviso,
): Promise<RascunhoDoAviso> {
  const d = await dependenciasDoAviso();
  const { contexto, canal } = await conferirRegras(entrada);

  const itens: ItemParaOPedido[] = contexto.itens.map((i) => ({
    codigo: i.codigo as CodigoDePendencia,
    campos: CATALOGO[i.codigo as CodigoDePendencia]?.campos ?? [],
    notas: i.notas.map((n) => ({ rotulo: `${ROTULO_DO_MODELO[n.modelo]} ${agrupar(n.numero)}` })),
    notasTotal: i.notasTotal,
    valorEmJogo: i.valorEmJogo,
    ncm: i.ncm,
    nbs: i.nbs,
    descricao: i.descricao,
  }));
  const { pedido, valores } = montarPedidoDoAviso({
    cliente: contexto.cliente.nome,
    contato: contexto.contato.nome,
    escritorio: contexto.escritorio.nome,
    itens,
  });

  const redigido = await redigirComGuardas(pedido, valores, ctx.escritorioId);
  const rodape = rodapeDoAviso(contexto.whatsapp.canalDeAtendimento);
  const avisadas = await d.repositorio.avisadasRecentemente(entrada.contatoId, paraItens(entrada));

  const itensDoRascunho: ItemDoRascunho[] = itens.map((item, i) => ({
    causaId: contexto.itens[i]!.causaId,
    codigo: item.codigo,
    titulo: tituloDoCodigo(item.codigo),
    notas: item.notas.map((n) => n.rotulo),
    notasTotal: item.notasTotal ?? item.notas.length,
  }));

  return {
    texto: rodape ? `${redigido.texto}\n\n${rodape}` : redigido.texto,
    assunto: assuntoDoAviso(contexto.escritorio.nome),
    origem: redigido.origem,
    motivo: redigido.motivo,
    modelo: redigido.modelo,
    canal,
    itens: itensDoRascunho,
    avisadasRecentemente: avisadas,
    pedidoParaIA: pedido,
  };
}

export async function enviarAviso(
  ctx: Contexto,
  entrada: z.output<typeof enviarAvisoEntrada>,
  idRequisicao: string,
): Promise<Aviso> {
  const d = await dependenciasDoAviso();
  await conferirRegras(entrada);

  for (const texto of [entrada.texto, entrada.assunto]) {
    const conferido = conferirTextoDoAviso(texto);
    if (!conferido.ok) {
      if (conferido.motivo === "vazio" || conferido.motivo === "longo") {
        throw new ErroDeRota("VALIDACAO", "Texto inválido.", [
          { campo: "texto", codigo: conferido.motivo },
        ]);
      }
      throw recusar("TEXTO_COM_DADO_PESSOAL", "texto");
    }
  }

  let id: string | null;
  try {
    id = await d.repositorio.criar({
      clienteId: entrada.clienteId,
      contatoId: entrada.contatoId,
      canal: entrada.canal,
      assunto: entrada.assunto,
      texto: entrada.texto,
      origem: entrada.origemDoTexto,
      editado: entrada.editado,
      // O modelo e o motivo da reserva do rascunho não voltam do navegador; o banco guarda só a origem.
      modelo: null,
      motivoReserva: null,
      itens: paraItens(entrada),
      idRequisicao,
    });
  } catch (erro) {
    if (erro instanceof RecusaDoAviso) throw recusaParaRota(erro);
    throw erro;
  }
  if (!id) throw naoEncontrado();
  const criado = await d.repositorio.detalhe(id);
  if (!criado) throw naoEncontrado();
  return comTitulos(semTexto(criado));
}

export async function listarAvisos(ctx: Contexto, consulta: z.output<typeof listarAvisosConsulta>) {
  const d = await dependenciasDoAviso();
  const { total, itens } = await d.repositorio.listar({
    ...(consulta.clienteId ? { clienteId: consulta.clienteId } : {}),
    ...(consulta.causaId ? { causaId: consulta.causaId } : {}),
    ...(consulta.notaId ? { notaId: consulta.notaId } : {}),
    ...(consulta.situacao ? { situacao: consulta.situacao } : {}),
    pagina: consulta.pagina,
    porPagina: consulta.porPagina,
  });
  return {
    // A lista nunca leva o texto; ele só sai pelo detalhe.
    itens: itens.map((a) => comTitulos(semTexto(a))),
    paginacao: paginar(total, consulta.pagina, consulta.porPagina),
  };
}

export async function detalheDoAviso(ctx: Contexto, avisoId: string): Promise<AvisoComTexto> {
  const d = await dependenciasDoAviso();
  const aviso: AvisoComTextoDoBanco | null = await d.repositorio.detalhe(avisoId);
  if (!aviso) throw naoEncontrado();
  return comTitulos(aviso);
}
