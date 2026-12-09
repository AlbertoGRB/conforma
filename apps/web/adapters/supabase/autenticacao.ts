import { ErroDeRota } from "@/server/erros";
import type { PortaAutenticacao } from "@/server/portas";
import { clienteAdmin } from "./admin";
import { clienteDoServidor } from "./servidor";
import { nomeDoUsuario } from "./sessao";

type ErroDeAuth = { code?: string | undefined; status?: number | undefined };

const ehLimiteDoAuth = (erro: ErroDeAuth) =>
  erro.status === 429 || erro.code?.includes("rate_limit") === true;

function recusarPorLimite(): never {
  throw new ErroDeRota("LIMITE", "Muitas tentativas. Tente de novo em instantes.", undefined, {
    "Retry-After": "60",
  });
}

export function criarAutenticacao(): PortaAutenticacao {
  return {
    async criarConta({ nome, email, senha }, redirecionarPara) {
      const banco = await clienteDoServidor();
      const { data, error } = await banco.auth.signUp({
        email,
        password: senha,
        options: { data: { nome }, emailRedirectTo: redirecionarPara },
      });
      if (!error) return data.session ? "entrou" : "ok";
      if (error.code === "email_exists" || error.code === "user_already_exists") return "ja_existe";
      if (error.code === "weak_password") return "senha_fraca";
      if (ehLimiteDoAuth(error)) recusarPorLimite();
      throw new Error(`cadastro falhou (${error.code ?? error.status ?? "sem código"})`);
    },

    // A API de administração do Auth: é ela que cria a conta já confirmada, sem novo e-mail.
    async criarContaConfirmada({ nome, email, senha }) {
      const { data, error } = await clienteAdmin().auth.admin.createUser({
        email,
        password: senha,
        email_confirm: true,
        user_metadata: { nome },
      });
      if (!error) return { id: data.user.id };
      if (error.code === "email_exists" || error.code === "user_already_exists") return "ja_existe";
      if (error.code === "weak_password") return "senha_fraca";
      if (ehLimiteDoAuth(error)) recusarPorLimite();
      throw new Error(
        `cadastro pelo convite falhou (${error.code ?? error.status ?? "sem código"})`,
      );
    },

    async apagarConta(id) {
      const { error } = await clienteAdmin().auth.admin.deleteUser(id);
      if (error)
        throw new Error(`desfazer a conta falhou (${error.code ?? error.status ?? "sem código"})`);
    },

    async entrar(email, senha) {
      const banco = await clienteDoServidor();
      const { data, error } = await banco.auth.signInWithPassword({ email, password: senha });
      if (error) {
        if (ehLimiteDoAuth(error)) recusarPorLimite();
        if (error.code === "email_not_confirmed") {
          throw new ErroDeRota("SEM_SESSAO", "Confirme seu e-mail para entrar.");
        }
        if (error.status && error.status < 500) return null;
        throw new Error(`entrada falhou (${error.code ?? error.status ?? "sem código"})`);
      }
      return { id: data.user.id, email: data.user.email ?? email, nome: nomeDoUsuario(data.user) };
    },

    async sair() {
      const banco = await clienteDoServidor();
      const { error } = await banco.auth.signOut();
      if (error) throw new Error("saída falhou");
    },

    async pedirRecuperacao(email, redirecionarPara) {
      const banco = await clienteDoServidor();
      const { error } = await banco.auth.resetPasswordForEmail(email, {
        redirectTo: redirecionarPara,
      });
      // A resposta é sempre a mesma; só o limite do Auth merece aviso.
      if (error && ehLimiteDoAuth(error)) recusarPorLimite();
    },

    async trocarSenha(senha) {
      const banco = await clienteDoServidor();
      const { error } = await banco.auth.updateUser({ password: senha });
      if (!error) return;
      if (error.code === "weak_password" || error.code === "same_password") {
        throw new ErroDeRota("VALIDACAO", "Escolha uma senha diferente e mais forte.", [
          { campo: "senha", codigo: error.code },
        ]);
      }
      throw new Error(`troca de senha falhou (${error.code ?? error.status ?? "sem código"})`);
    },

    async trocarCodigoPorSessao(code) {
      const banco = await clienteDoServidor();
      const { error } = await banco.auth.exchangeCodeForSession(code);
      return !error;
    },
  };
}
