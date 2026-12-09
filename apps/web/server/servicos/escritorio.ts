import { cnpjValido, normalizarCnpj } from "@conforma/dominio/cnpj";
import {
  DOCUMENTOS_DE_ACEITE,
  type Escritorio,
  type Eu,
  type atualizarEscritorioEntrada,
  type criarEscritorioEntrada,
} from "@/shared/contratos/v1";
import type { z } from "zod";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type {
  Contexto,
  ContextoSemEscritorio,
  Documento,
  EscritorioLinha,
  UsuarioAtual,
} from "../portas";

/** Versão vigente de cada documento. Subir uma versão pede novo aceite de todo mundo. */
export const VERSOES_VIGENTES: Record<Documento, string> = {
  termos: "2026-11-24",
  privacidade: "2026-11-24",
  dpa: "2026-11-24",
};

const UM_MEGA = 1024 * 1024;
const TIPOS_DE_LOGO = {
  png: { mime: "image/png", assinatura: [0x89, 0x50, 0x4e, 0x47] },
  jpg: { mime: "image/jpeg", assinatura: [0xff, 0xd8, 0xff] },
} as const;

export async function paraEscritorio(linha: EscritorioLinha): Promise<Escritorio> {
  const d = await dependencias();
  return {
    id: linha.id,
    cnpj: linha.cnpj,
    nome: linha.nome,
    nomeFantasia: linha.nomeFantasia,
    logoUrl: linha.logoCaminho ? await d.escritorios.urlAssinadaDoLogo(linha.logoCaminho) : null,
    corMarca: linha.corMarca,
    emailContato: linha.emailContato,
  };
}

/** O aceite é do escritório: pendente até um dono dar o aceite da versão vigente. */
export async function aceitesPendentes(
  escritorioId: string | null,
): Promise<Eu["aceitesPendentes"]> {
  if (!escritorioId) return [...DOCUMENTOS_DE_ACEITE];
  const d = await dependencias();
  const feitos = await d.escritorios.aceitesDoEscritorio(escritorioId);
  return DOCUMENTOS_DE_ACEITE.filter(
    (documento) =>
      !feitos.some((a) => a.documento === documento && a.versao === VERSOES_VIGENTES[documento]),
  );
}

export async function montarEu(usuario: UsuarioAtual): Promise<Eu> {
  const d = await dependencias();
  const membro = await d.sessao.escritorioDoUsuario(usuario.id);
  const linha = membro ? await d.escritorios.obter(membro.escritorioId) : null;
  return {
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email },
    escritorio: linha ? await paraEscritorio(linha) : null,
    papel: linha && membro ? membro.papel : null,
    aceitesPendentes: await aceitesPendentes(linha?.id ?? null),
  };
}

export async function euDaSessao(): Promise<Eu> {
  const d = await dependencias();
  const usuario = await d.sessao.usuarioAtual();
  if (!usuario) throw new ErroDeRota("SEM_SESSAO", "Entre para continuar.");
  return montarEu(usuario);
}

function exigirAceitesVigentes(itens: { documento: Documento; versao: string }[]): void {
  const completos = DOCUMENTOS_DE_ACEITE.every((documento) =>
    itens.some((i) => i.documento === documento && i.versao === VERSOES_VIGENTES[documento]),
  );
  if (!completos) {
    throw new ErroDeRota(
      "REGRA_DE_NEGOCIO",
      "Aceite os termos, a privacidade e o DPA na versão vigente.",
      [{ campo: "aceites", codigo: "versao_desatualizada" }],
    );
  }
}

export async function criarEscritorio(
  ctx: ContextoSemEscritorio,
  entrada: z.output<typeof criarEscritorioEntrada>,
): Promise<Escritorio> {
  const d = await dependencias();
  if (ctx.escritorioId) {
    throw new ErroDeRota("REGRA_DE_NEGOCIO", "Você já faz parte de um escritório.");
  }
  const cnpj = normalizarCnpj(entrada.cnpj);
  if (!cnpj || !cnpjValido(cnpj)) {
    throw new ErroDeRota("VALIDACAO", "O CNPJ informado não é válido.", [
      { campo: "cnpj", codigo: "cnpj_invalido" },
    ]);
  }
  exigirAceitesVigentes(entrada.aceites);

  const id = await d.escritorios.criar({
    cnpj,
    nome: entrada.nome,
    nomeExibicao: entrada.nomeExibicao,
  });
  if (entrada.nomeFantasia)
    await d.escritorios.atualizar(id, { nomeFantasia: entrada.nomeFantasia });
  await d.escritorios.registrarAceites(id, ctx.usuarioId, entrada.aceites);

  const linha = await d.escritorios.obter(id);
  if (!linha) throw new Error("escritório criado e não encontrado");
  return paraEscritorio(linha);
}

export async function obterEscritorio(ctx: Contexto): Promise<Escritorio> {
  const d = await dependencias();
  const linha = await d.escritorios.obter(ctx.escritorioId);
  if (!linha) throw new ErroDeRota("NAO_ENCONTRADO", "Escritório não encontrado.");
  return paraEscritorio(linha);
}

export async function atualizarEscritorio(
  ctx: Contexto,
  entrada: z.output<typeof atualizarEscritorioEntrada>,
): Promise<Escritorio> {
  const d = await dependencias();
  const campos = {
    ...(entrada.nome !== undefined ? { nome: entrada.nome } : {}),
    ...(entrada.nomeFantasia !== undefined ? { nomeFantasia: entrada.nomeFantasia } : {}),
    ...(entrada.corMarca !== undefined ? { corMarca: entrada.corMarca } : {}),
    ...(entrada.emailContato !== undefined ? { emailContato: entrada.emailContato } : {}),
  };
  const linha = await d.escritorios.atualizar(ctx.escritorioId, campos);
  if (!linha) throw new ErroDeRota("NAO_ENCONTRADO", "Escritório não encontrado.");
  return paraEscritorio(linha);
}

export async function registrarAceites(
  ctx: Contexto,
  documentos: { documento: Documento; versao: string }[],
): Promise<{ aceitos: Documento[] }> {
  const d = await dependencias();
  for (const item of documentos) {
    if (item.versao !== VERSOES_VIGENTES[item.documento]) {
      throw new ErroDeRota("REGRA_DE_NEGOCIO", "A versão do documento não é a vigente.", [
        { campo: "documentos", codigo: "versao_desatualizada" },
      ]);
    }
  }
  const feitos = await d.escritorios.aceitesDoEscritorio(ctx.escritorioId);
  const novos = documentos.filter(
    (item) => !feitos.some((f) => f.documento === item.documento && f.versao === item.versao),
  );
  await d.escritorios.registrarAceites(ctx.escritorioId, ctx.usuarioId, novos);
  return { aceitos: documentos.map((item) => item.documento) };
}

type TipoDetectado = { extensao: string; mime: string };

/** Confere o conteúdo, não só o nome: o tipo declarado pelo navegador não vale como prova. */
export function detectarTipoDoLogo(bytes: Uint8Array): TipoDetectado | null {
  for (const [extensao, tipo] of Object.entries(TIPOS_DE_LOGO)) {
    if (tipo.assinatura.every((byte, i) => bytes[i] === byte)) return { extensao, mime: tipo.mime };
  }
  const inicio = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart().toLowerCase();
  if (inicio.startsWith("<svg") || (inicio.startsWith("<?xml") && inicio.includes("<svg"))) {
    const todo = new TextDecoder().decode(bytes).toLowerCase();
    const perigoso = /<script|<foreignobject|\son\w+\s*=|javascript:|<iframe|<embed|<object/.test(
      todo,
    );
    return perigoso ? null : { extensao: "svg", mime: "image/svg+xml" };
  }
  return null;
}

export async function enviarLogo(ctx: Contexto, formulario: FormData | null): Promise<Escritorio> {
  const d = await dependencias();
  const arquivo = formulario?.get("arquivo");
  if (!(arquivo instanceof File)) {
    throw new ErroDeRota("VALIDACAO", "Envie o arquivo no campo arquivo.", [
      { campo: "arquivo", codigo: "obrigatorio" },
    ]);
  }
  if (arquivo.size > UM_MEGA) {
    throw new ErroDeRota("CORPO_GRANDE", "O logo passa de 1 MB.");
  }
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const tipo = detectarTipoDoLogo(bytes);
  if (!tipo) {
    throw new ErroDeRota("VALIDACAO", "Use um logo em PNG, JPG ou SVG sem scripts.", [
      { campo: "arquivo", codigo: "tipo_invalido" },
    ]);
  }
  const caminho = await d.escritorios.gravarLogo(ctx.escritorioId, tipo.extensao, tipo.mime, bytes);
  const linha = await d.escritorios.atualizar(ctx.escritorioId, { logoCaminho: caminho });
  if (!linha) throw new ErroDeRota("NAO_ENCONTRADO", "Escritório não encontrado.");
  return paraEscritorio(linha);
}
