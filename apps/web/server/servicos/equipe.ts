import type { z } from "zod";
import type {
  Convite,
  ConviteEnviado,
  ConviteParaCadastro,
  Equipe,
  Eu,
  Membro,
  Papel,
  convidarEntrada,
  criarContaPeloConviteEntrada,
} from "@/shared/contratos/v1";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { ConviteLinha, Contexto, MembroLinha } from "../portas";
import { serializarLog } from "../log";
import { hashDoToken } from "../token";
import { montarEu } from "./escritorio";
import { exigirQueCabeNoPlano } from "./limite-do-plano";

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

function situacaoDoConvite(c: ConviteLinha, agora: Date): Convite["situacao"] {
  if (c.aceitoEm) return "aceito";
  if (c.canceladoEm) return "cancelado";
  return new Date(c.expiraEm) < agora ? "vencido" : "pendente";
}

const paraConvite = (c: ConviteLinha, agora: Date): Convite => ({
  id: c.id,
  email: c.email,
  papel: c.papel,
  expiraEm: c.expiraEm,
  situacao: situacaoDoConvite(c, agora),
});

const paraMembro = (m: MembroLinha): Membro => ({
  usuarioId: m.usuarioId,
  nome: m.nome,
  email: m.email,
  papel: m.papel,
  desde: m.desde,
});

const naoEncontrado = (o: string) => new ErroDeRota("NAO_ENCONTRADO", `${o} não encontrado.`);

export async function listarEquipe(ctx: Contexto): Promise<Equipe> {
  const d = await dependencias();
  const [membros, convites] = await Promise.all([
    d.equipe.membros(ctx.escritorioId),
    d.equipe.convites(ctx.escritorioId),
  ]);
  const agora = d.agora();
  return {
    membros: membros.map(paraMembro),
    convites: convites.map((c) => paraConvite(c, agora)),
  };
}

/** O escritório nunca fica sem dono: a rota confere antes e o gatilho do banco confere de novo. */
async function garantirOutroDono(ctx: Contexto, alvo: MembroLinha, novoPapel: Papel | null) {
  if (alvo.papel !== "dono" || novoPapel === "dono") return;
  const d = await dependencias();
  const membros = await d.equipe.membros(ctx.escritorioId);
  if (membros.filter((m) => m.papel === "dono").length <= 1) {
    throw new ErroDeRota("REGRA_DE_NEGOCIO", "O escritório precisa ter ao menos um dono.");
  }
}

export async function mudarPapel(ctx: Contexto, usuarioId: string, papel: Papel): Promise<Membro> {
  const d = await dependencias();
  const membros = await d.equipe.membros(ctx.escritorioId);
  const alvo = membros.find((m) => m.usuarioId === usuarioId);
  if (!alvo) throw naoEncontrado("Membro");
  await garantirOutroDono(ctx, alvo, papel);
  if (!(await d.equipe.mudarPapel(ctx.escritorioId, usuarioId, papel)))
    throw naoEncontrado("Membro");
  return paraMembro({ ...alvo, papel });
}

export async function removerMembro(ctx: Contexto, usuarioId: string): Promise<void> {
  const d = await dependencias();
  const membros = await d.equipe.membros(ctx.escritorioId);
  const alvo = membros.find((m) => m.usuarioId === usuarioId);
  if (!alvo) throw naoEncontrado("Membro");
  await garantirOutroDono(ctx, alvo, null);
  if (!(await d.equipe.remover(ctx.escritorioId, usuarioId))) throw naoEncontrado("Membro");
}

/**
 * Manda o e-mail do convite. Com `CONVITE_COM_LINK`, o link volta para o dono copiar, e um e-mail
 * recusado (sem domínio verificado) não perde o convite. Sem ele, o e-mail é o único caminho e a
 * falha sobe como erro.
 */
async function enviarConvite(
  ctx: Contexto,
  convite: ConviteLinha,
  token: string,
): Promise<{ link: string | null; emailEnviado: boolean }> {
  const d = await dependencias();
  const escritorio = await d.escritorios.obter(ctx.escritorioId);
  const link = `${d.urlPublica()}/convite?token=${encodeURIComponent(token)}`;
  const comLink = d.conviteComLink();
  try {
    await d.email.enviarConvite({
      para: convite.email,
      escritorioNome: escritorio?.nome ?? "seu escritório",
      papel: convite.papel,
      link,
      expiraEm: new Date(convite.expiraEm),
    });
  } catch (erro) {
    if (!comLink) throw erro;
    d.registrarLog(
      serializarLog({
        nivel: "info",
        evento: "convite_sem_email",
        escritorioId: ctx.escritorioId,
        conviteId: convite.id,
      }),
    );
    return { link, emailEnviado: false };
  }
  return { link: comLink ? link : null, emailEnviado: true };
}

export async function convidar(
  ctx: Contexto,
  entrada: z.output<typeof convidarEntrada>,
): Promise<ConviteEnviado> {
  const d = await dependencias();
  const agora = d.agora();

  const [membros, convites] = await Promise.all([
    d.equipe.membros(ctx.escritorioId),
    d.equipe.convites(ctx.escritorioId),
  ]);
  const jaEhMembro = membros.some((m) => m.email.toLowerCase() === entrada.email);
  const jaConvidado = convites.some(
    (c) => c.email.toLowerCase() === entrada.email && situacaoDoConvite(c, agora) === "pendente",
  );
  if (jaEhMembro || jaConvidado) {
    throw new ErroDeRota("DUPLICADO", "Essa pessoa já está na equipe ou já tem um convite aberto.");
  }

  await exigirQueCabeNoPlano(ctx, "pessoa");

  const token = d.novoToken();
  const criado = await d.equipe.criarConvite({
    escritorioId: ctx.escritorioId,
    email: entrada.email,
    papel: entrada.papel,
    tokenHash: hashDoToken(token),
    expiraEm: new Date(agora.getTime() + SETE_DIAS_MS),
    criadoPor: ctx.usuarioId,
  });
  const envio = await enviarConvite(ctx, criado, token);
  return { ...paraConvite(criado, agora), ...envio };
}

async function conviteAberto(ctx: Contexto, id: string): Promise<ConviteLinha> {
  const d = await dependencias();
  const convite = await d.equipe.convite(ctx.escritorioId, id);
  if (!convite) throw naoEncontrado("Convite");
  if (convite.aceitoEm || convite.canceladoEm) {
    throw new ErroDeRota("REGRA_DE_NEGOCIO", "Esse convite já foi aceito ou cancelado.");
  }
  return convite;
}

/** Só o hash fica guardado, então reenviar gera um token novo e renova a validade. */
export async function reenviarConvite(ctx: Contexto, id: string): Promise<ConviteEnviado> {
  const d = await dependencias();
  const convite = await conviteAberto(ctx, id);
  const agora = d.agora();
  const token = d.novoToken();
  const expiraEm = new Date(agora.getTime() + SETE_DIAS_MS);
  if (!(await d.equipe.trocarTokenDoConvite(id, hashDoToken(token), expiraEm))) {
    throw naoEncontrado("Convite");
  }
  const renovado = { ...convite, expiraEm: expiraEm.toISOString() };
  const envio = await enviarConvite(ctx, renovado, token);
  return { ...paraConvite(renovado, agora), ...envio };
}

export async function cancelarConvite(ctx: Contexto, id: string): Promise<void> {
  const d = await dependencias();
  await conviteAberto(ctx, id);
  if (!(await d.equipe.cancelarConvite(id, d.agora()))) throw naoEncontrado("Convite");
}

/** Vencido, cancelado ou de outro e-mail respondem igual: quem erra o token não aprende o motivo. */
export async function aceitarConvite(token: string): Promise<Eu> {
  const d = await dependencias();
  const usuario = await d.sessao.usuarioAtual();
  if (!usuario) throw new ErroDeRota("SEM_SESSAO", "Entre para aceitar o convite.");
  const escritorioId = await d.equipe.aceitarConvite(token);
  if (!escritorioId) {
    throw new ErroDeRota(
      "REGRA_DE_NEGOCIO",
      "Convite inválido, vencido ou enviado para outro e-mail.",
    );
  }
  return montarEu(usuario);
}

const conviteQueNaoVale = () =>
  new ErroDeRota(
    "REGRA_DE_NEGOCIO",
    "Este convite não vale mais: já foi usado, foi cancelado ou venceu. Peça um novo a quem convidou você.",
  );

const jaTemConta = () =>
  new ErroDeRota(
    "DUPLICADO",
    "Já existe uma conta com este e-mail. Entre com ela para aceitar o convite.",
  );

/** A tela do link mostra o convite antes do cadastro. Vencido, usado, cancelado e token errado respondem igual. */
export async function consultarConvite(token: string): Promise<ConviteParaCadastro> {
  const d = await dependencias();
  const convite = await d.equipe.conviteParaCadastro(token);
  if (!convite) throw conviteQueNaoVale();
  return { ...convite };
}

/**
 * Quem chegou pelo link e ainda não tem conta: a conta nasce confirmada com o e-mail do convite
 * (o link chegou nessa caixa), o convite é aceito e a sessão abre. Se o aceite falhar, a conta é desfeita.
 */
export async function criarContaPeloConvite(
  entrada: z.output<typeof criarContaPeloConviteEntrada>,
): Promise<Eu> {
  const d = await dependencias();
  const convite = await d.equipe.conviteParaCadastro(entrada.token);
  if (!convite) throw conviteQueNaoVale();
  if (convite.temConta) throw jaTemConta();

  const conta = await d.autenticacao.criarContaConfirmada({
    nome: entrada.nome,
    email: convite.email,
    senha: entrada.senha,
  });
  if (conta === "ja_existe") throw jaTemConta();
  if (conta === "senha_fraca") {
    throw new ErroDeRota("VALIDACAO", "Escolha uma senha mais forte.", [
      { campo: "senha", codigo: "senha_fraca" },
    ]);
  }

  let escritorioId: string | null;
  try {
    escritorioId = await d.equipe.aceitarConviteDaContaNova(entrada.token, conta.id);
  } catch (erro) {
    await d.autenticacao.apagarConta(conta.id);
    throw erro;
  }
  if (!escritorioId) {
    await d.autenticacao.apagarConta(conta.id);
    throw conviteQueNaoVale();
  }

  const usuario = await d.autenticacao.entrar(convite.email, entrada.senha);
  if (!usuario) throw new Error("a conta criada pelo convite não conseguiu entrar");
  return montarEu(usuario);
}
