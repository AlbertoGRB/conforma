import { ErroDeBanco } from "@/server/erros";
import type { ConviteLinha, RepositorioEquipe } from "@/server/portas";
import { clienteAdmin } from "./admin";
import { conferir, conferirExistente } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

const LIMITE_DE_CONVITES = 100;
// O token_hash não é legível pela sessão da pessoa: as consultas listam as colunas, nunca `*`.
const COLUNAS_DO_CONVITE =
  "id, escritorio_id, email, papel, expira_em, aceito_em, cancelado_em, criado_por, criado_em" as const;
// aceitar_convite recusa vencido, usado, inexistente e outro e-mail do mesmo jeito (22023, convite_invalido).
const RECUSAS_DO_CONVITE = new Set(["22023", "42501"]);

type LinhaConvite = Omit<Database["public"]["Tables"]["convite"]["Row"], "token_hash">;

const paraConvite = (l: LinhaConvite): ConviteLinha => ({
  id: l.id,
  email: l.email,
  papel: l.papel,
  expiraEm: l.expira_em,
  aceitoEm: l.aceito_em,
  canceladoEm: l.cancelado_em,
});

export function criarRepositorioEquipe(): RepositorioEquipe {
  return {
    async membros() {
      const banco = await clienteDoServidor();
      const linhas = conferir(await banco.rpc("equipe_do_escritorio")) ?? [];
      return linhas.map((l) => ({
        usuarioId: l.usuario_id,
        nome: l.nome,
        email: l.email,
        papel: l.papel,
        desde: l.desde,
      }));
    },

    async mudarPapel(escritorioId, usuarioId, papel) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("membro")
            .update({ papel })
            .eq("escritorio_id", escritorioId)
            .eq("usuario_id", usuarioId)
            .select("usuario_id"),
        ) ?? [];
      return linhas.length > 0;
    },

    async remover(escritorioId, usuarioId) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("membro")
            .delete()
            .eq("escritorio_id", escritorioId)
            .eq("usuario_id", usuarioId)
            .select("usuario_id"),
        ) ?? [];
      return linhas.length > 0;
    },

    async convites(escritorioId) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("convite")
            .select(COLUNAS_DO_CONVITE)
            .eq("escritorio_id", escritorioId)
            .order("criado_em", { ascending: false })
            .limit(LIMITE_DE_CONVITES),
        ) ?? [];
      return linhas.map(paraConvite);
    },

    async convite(escritorioId, id) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("convite")
          .select(COLUNAS_DO_CONVITE)
          .eq("escritorio_id", escritorioId)
          .eq("id", id)
          .maybeSingle(),
      );
      return linha ? paraConvite(linha) : null;
    },

    async criarConvite(entrada) {
      const banco = await clienteDoServidor();
      const linha = conferirExistente(
        await banco
          .from("convite")
          .insert({
            escritorio_id: entrada.escritorioId,
            email: entrada.email,
            papel: entrada.papel,
            token_hash: entrada.tokenHash,
            expira_em: entrada.expiraEm.toISOString(),
            criado_por: entrada.criadoPor,
          })
          .select(COLUNAS_DO_CONVITE)
          .single(),
      );
      return paraConvite(linha);
    },

    async trocarTokenDoConvite(id, tokenHash, expiraEm) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("convite")
            .update({ token_hash: tokenHash, expira_em: expiraEm.toISOString() })
            .eq("id", id)
            .select("id"),
        ) ?? [];
      return linhas.length > 0;
    },

    async cancelarConvite(id, quando) {
      const banco = await clienteDoServidor();
      const linhas =
        conferir(
          await banco
            .from("convite")
            .update({ cancelado_em: quando.toISOString() })
            .eq("id", id)
            .select("id"),
        ) ?? [];
      return linhas.length > 0;
    },

    async aceitarConvite(token) {
      const banco = await clienteDoServidor();
      const { data, error } = await banco.rpc("aceitar_convite", { token });
      if (!error) return data;
      if (error.code && RECUSAS_DO_CONVITE.has(error.code)) return null;
      if (error.code === "23505") throw new ErroDeBanco("duplicado"); // ja_e_membro
      if (error.code === "P0001") throw new ErroDeBanco("regra"); // ultimo_dono
      throw new Error(`aceite do convite falhou (${error.code ?? "sem código"})`);
    },

    // As duas abaixo rodam antes de existir sessão (o visitante só tem o token), então vão pelo
    // service_role; no banco elas também são só dele.
    async conviteParaCadastro(token) {
      const linhas = conferir(
        await clienteAdmin().rpc("convite_para_cadastro", { p_token: token }),
      );
      const linha = linhas?.[0];
      if (!linha) return null;
      return {
        escritorioNome: linha.escritorio_nome,
        email: linha.email,
        papel: linha.papel,
        expiraEm: new Date(linha.expira_em).toISOString(),
        temConta: linha.tem_conta,
      };
    },

    async aceitarConviteDaContaNova(token, usuarioId) {
      const { data, error } = await clienteAdmin().rpc("aceitar_convite_da_conta_nova", {
        p_token: token,
        p_usuario: usuarioId,
      });
      if (!error) return data;
      if (error.code && RECUSAS_DO_CONVITE.has(error.code)) return null;
      if (error.code === "23505") throw new ErroDeBanco("duplicado");
      throw new Error(`aceite do convite pela conta nova falhou (${error.code ?? "sem código"})`);
    },
  };
}
