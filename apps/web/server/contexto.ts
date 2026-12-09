import type { Papel } from "@/shared/contratos/v1";
import { dependencias } from "./dependencias";
import { ErroDeRota } from "./erros";
import type { Contexto, ContextoSemEscritorio } from "./portas";

/** 401 sem sessão. A pessoa pode ainda não ter escritório: `escritorioId` e `papel` vêm nulos. */
export async function contextoDaRequisicao(): Promise<ContextoSemEscritorio> {
  const d = await dependencias();
  const usuario = await d.sessao.usuarioAtual();
  if (!usuario) throw new ErroDeRota("SEM_SESSAO", "Entre para continuar.");
  const membro = await d.sessao.escritorioDoUsuario(usuario.id);
  return {
    usuarioId: usuario.id,
    escritorioId: membro?.escritorioId ?? null,
    papel: membro?.papel ?? null,
  };
}

/** 403 quando o papel da pessoa não está na lista. */
export function exigirPapel(ctx: { papel: Papel | null }, papeis: readonly Papel[]): void {
  if (!ctx.papel || !papeis.includes(ctx.papel)) {
    throw new ErroDeRota("SEM_PERMISSAO", "Você não tem permissão para isso.");
  }
}

export function exigirEscritorio(ctx: ContextoSemEscritorio): Contexto {
  if (!ctx.escritorioId || !ctx.papel) {
    throw new ErroDeRota("SEM_PERMISSAO", "Crie ou entre em um escritório primeiro.");
  }
  return { usuarioId: ctx.usuarioId, escritorioId: ctx.escritorioId, papel: ctx.papel };
}
