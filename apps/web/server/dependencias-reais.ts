import { criarContaPeloBanco } from "@/adapters/supabase/conta";
import { criarEnviadorSmtp } from "@/adapters/email/smtp";
import { criarConsultaCnpjReal } from "@/adapters/cnpj";
import { criarAutenticacao } from "@/adapters/supabase/autenticacao";
import { consumirLimitePeloBanco } from "@/adapters/supabase/limite";
import {
  criarRepositorioClientes,
  criarRepositorioContatos,
} from "@/adapters/supabase/repositorio-clientes";
import { criarRepositorioEquipe } from "@/adapters/supabase/repositorio-equipe";
import { criarRepositorioEscritorios } from "@/adapters/supabase/repositorio-escritorios";
import { criarSessao } from "@/adapters/supabase/sessao";
import { emProducao, exigirVariavel } from "./ambiente";
import type { Dependencias } from "./portas";
import { novoToken } from "./token";
import { verificarTurnstile } from "./turnstile";

/** Só o servidor de verdade passa por aqui; os testes montam as dependências à mão. */
export function montarDependenciasReais(): Dependencias {
  const agora = () => new Date();
  const consulta = criarConsultaCnpjReal(agora);
  let enviador: ReturnType<typeof criarEnviadorSmtp> | null = null;
  return {
    sessao: criarSessao(),
    autenticacao: criarAutenticacao(),
    escritorios: criarRepositorioEscritorios(),
    equipe: criarRepositorioEquipe(),
    clientes: criarRepositorioClientes(),
    contatos: criarRepositorioContatos(),
    conta: criarContaPeloBanco(),
    cnpj: { consultar: (cnpj) => consulta.consultarDetalhado(cnpj) },
    email: {
      enviarConvite: (convite) => (enviador ??= criarEnviadorSmtp()).enviarConvite(convite),
    },
    consumirLimite: consumirLimitePeloBanco,
    turnstile: (token, ip) => verificarTurnstile(token, ip),
    conviteComLink: () => process.env.CONVITE_COM_LINK === "1",
    urlPublica: () =>
      emProducao()
        ? exigirVariavel("URL_PUBLICA")
        : (process.env.URL_PUBLICA ?? "http://localhost:3000"),
    agora,
    novoToken,
    registrarLog: (linha) => console.log(linha),
  };
}
