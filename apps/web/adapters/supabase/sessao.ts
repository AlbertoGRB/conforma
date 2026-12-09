import type { PortaSessao, UsuarioAtual } from "@/server/portas";
import { conferir } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";

export function nomeDoUsuario(usuario: {
  email?: string | undefined;
  user_metadata?: unknown;
}): string {
  const meta = usuario.user_metadata as { nome?: unknown } | undefined;
  if (typeof meta?.nome === "string" && meta.nome) return meta.nome;
  return usuario.email?.split("@")[0] ?? "";
}

export function criarSessao(): PortaSessao {
  return {
    async usuarioAtual(): Promise<UsuarioAtual | null> {
      const banco = await clienteDoServidor();
      const { data, error } = await banco.auth.getUser();
      if (error || !data.user) return null;
      return {
        id: data.user.id,
        email: data.user.email ?? "",
        nome: nomeDoUsuario(data.user),
      };
    },

    async escritorioDoUsuario(usuarioId) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("membro")
          .select("escritorio_id, papel")
          .eq("usuario_id", usuarioId)
          .order("criado_em", { ascending: true })
          .limit(1)
          .maybeSingle(),
      );
      return linha ? { escritorioId: linha.escritorio_id, papel: linha.papel } : null;
    },
  };
}
