import { vi } from "vitest";
import { ErroDeBanco } from "../erros";
import type {
  AceiteLinha,
  ClienteLinha,
  ContatoLinha,
  ConviteLinha,
  Dependencias,
  EscritorioLinha,
  MembroLinha,
  UsuarioAtual,
} from "../portas";
import { hashDoToken } from "../token";
import { enquadramentoPadrao, regimeDoEnquadramento } from "@conforma/dominio/enquadramento";
import type { Papel } from "@/shared/contratos/v1";
import type { SituacaoConta } from "@conforma/dominio/plano";

export const ORIGEM = "http://localhost:3000";
export const ESCRITORIO_A = "11111111-1111-4111-8111-111111111111";
export const ESCRITORIO_B = "22222222-2222-4222-8222-222222222222";
export const USUARIO_DONO = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const USUARIO_ANALISTA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
export const USUARIO_LEITURA = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

type EstadoDaSessao = {
  usuario: UsuarioAtual | null;
  escritorioId: string | null;
  papel: Papel | null;
};

export type Falsas = Dependencias & {
  estado: EstadoDaSessao;
  linhasDeLog: string[];
  emailsEnviados: Parameters<Dependencias["email"]["enviarConvite"]>[0][];
  contadores: Map<string, number>;
  /** A conta do escritório nas rotas de teste: padrão ativa e sem aperto de limite. */
  plano: { situacao: SituacaoConta; limiteCnpjs: number; limitePessoas: number | null };
  entrarComo(papel: Papel | null, escritorioId?: string): void;
  dados: {
    membros: (Omit<MembroLinha, "email"> & { escritorioId: string })[];
    convites: (ConviteLinha & { escritorioId: string; tokenHash: string })[];
    clientes: (ClienteLinha & { escritorioId: string })[];
    contatos: (ContatoLinha & { escritorioId: string })[];
    escritorios: EscritorioLinha[];
    aceites: (AceiteLinha & { escritorioId: string; usuarioId: string })[];
  };
};

const USUARIO_POR_PAPEL: Record<Papel, UsuarioAtual> = {
  dono: { id: USUARIO_DONO, email: "dono@exemplo.test", nome: "Dona Teste" },
  analista: { id: USUARIO_ANALISTA, email: "analista@exemplo.test", nome: "Analista Teste" },
  leitura: { id: USUARIO_LEITURA, email: "leitura@exemplo.test", nome: "Leitura Teste" },
};

let sequencia = 0;
const novoId = () => `00000000-0000-4000-8000-${String(++sequencia).padStart(12, "0")}`;

/** Dependências em memória, sem banco e sem rede: servem para todo teste de rota. */
export function criarFalsas(): Falsas {
  const estado: EstadoDaSessao = { usuario: null, escritorioId: null, papel: null };
  const dados: Falsas["dados"] = {
    membros: [],
    convites: [],
    clientes: [],
    contatos: [],
    escritorios: [],
    aceites: [],
  };
  const contadores = new Map<string, number>();
  const plano: Falsas["plano"] = { situacao: "ativa", limiteCnpjs: 1000, limitePessoas: null };
  const emailsEnviados: Falsas["emailsEnviados"] = [];
  const linhasDeLog: string[] = [];
  let ordemDoToken = 0;
  /** Contas criadas pelo link do convite; as três de `USUARIO_POR_PAPEL` já existem. */
  const contasNovas: (UsuarioAtual & { senha: string })[] = [];
  const emailTemConta = (email: string) =>
    Object.values(USUARIO_POR_PAPEL).some((u) => u.email === email) ||
    contasNovas.some((c) => c.email === email);
  const conviteAberto = (token: string) =>
    dados.convites.find(
      (c) =>
        c.tokenHash === hashDoToken(token) &&
        !c.aceitoEm &&
        !c.canceladoEm &&
        new Date(c.expiraEm) > falsas.agora(),
    );

  const falsas: Falsas = {
    estado,
    dados,
    contadores,
    plano,
    emailsEnviados,
    linhasDeLog,
    entrarComo(papel, escritorioId = ESCRITORIO_A) {
      if (!papel) {
        estado.usuario = null;
        estado.escritorioId = null;
        estado.papel = null;
        return;
      }
      if (!dados.escritorios.some((e) => e.id === escritorioId)) {
        dados.escritorios.push({
          id: escritorioId,
          cnpj: "11222333000181",
          nome: "Contábil Aurora",
          nomeFantasia: null,
          logoCaminho: null,
          corMarca: null,
          emailContato: null,
        });
      }
      estado.usuario = USUARIO_POR_PAPEL[papel];
      estado.escritorioId = escritorioId;
      estado.papel = papel;
      if (!dados.membros.some((m) => m.usuarioId === estado.usuario?.id)) {
        dados.membros.push({
          escritorioId,
          usuarioId: estado.usuario.id,
          nome: estado.usuario.nome,
          papel,
          desde: "2026-11-24T10:00:00.000Z",
        });
      }
    },
    sessao: {
      usuarioAtual: async () => estado.usuario,
      escritorioDoUsuario: async () =>
        estado.escritorioId && estado.papel
          ? { escritorioId: estado.escritorioId, papel: estado.papel }
          : null,
    },
    autenticacao: {
      criarConta: vi.fn(async () => "ok" as const),
      criarContaConfirmada: vi.fn(
        async ({ nome, email, senha }: { nome: string; email: string; senha: string }) => {
          if (emailTemConta(email)) return "ja_existe" as const;
          const conta = { id: novoId(), email, nome, senha };
          contasNovas.push(conta);
          return { id: conta.id };
        },
      ),
      apagarConta: vi.fn(async (id: string) => {
        const posicao = contasNovas.findIndex((c) => c.id === id);
        if (posicao >= 0) contasNovas.splice(posicao, 1);
      }),
      entrar: vi.fn(async (email: string, senha: string) => {
        const nova = contasNovas.find((c) => c.email === email && c.senha === senha);
        if (nova) {
          estado.usuario = { id: nova.id, email: nova.email, nome: nova.nome };
          return estado.usuario;
        }
        return senha === "senha-certa-123" ? { id: USUARIO_DONO, email, nome: "Dona Teste" } : null;
      }),
      sair: vi.fn(async () => {}),
      pedirRecuperacao: vi.fn(async () => {}),
      trocarSenha: vi.fn(async () => {}),
      trocarCodigoPorSessao: vi.fn(async (code: string) => code === "codigo-bom"),
    },
    escritorios: {
      obter: async (id) => dados.escritorios.find((e) => e.id === id) ?? null,
      criar: async ({ cnpj, nome, nomeExibicao }) => {
        const id = ESCRITORIO_B;
        dados.escritorios.push({
          id,
          cnpj,
          nome,
          nomeFantasia: null,
          logoCaminho: null,
          corMarca: null,
          emailContato: null,
        });
        const usuario = estado.usuario;
        if (usuario) {
          dados.membros.push({
            escritorioId: id,
            usuarioId: usuario.id,
            nome: nomeExibicao,
            papel: "dono",
            desde: "2026-11-24T10:00:00.000Z",
          });
          estado.escritorioId = id;
          estado.papel = "dono";
        }
        return id;
      },
      atualizar: async (id, campos) => {
        const atual = dados.escritorios.find((e) => e.id === id);
        if (!atual) return null;
        Object.assign(atual, campos);
        return atual;
      },
      gravarLogo: async (escritorioId, extensao) => `${escritorioId}/logo.${extensao}`,
      urlAssinadaDoLogo: async (caminho) => `https://armazenamento.test/assinada/${caminho}`,
      aceitesDoEscritorio: async (escritorioId) =>
        dados.aceites.filter(
          (a) =>
            a.escritorioId === escritorioId &&
            dados.membros.some(
              (m) =>
                m.escritorioId === escritorioId &&
                m.usuarioId === a.usuarioId &&
                m.papel === "dono",
            ),
        ),
      registrarAceites: async (escritorioId, usuarioId, itens) => {
        for (const item of itens) dados.aceites.push({ ...item, escritorioId, usuarioId });
      },
    },
    equipe: {
      membros: async (escritorioId) =>
        dados.membros
          .filter((m) => m.escritorioId === escritorioId)
          .map((m) => ({
            usuarioId: m.usuarioId,
            nome: m.nome,
            papel: m.papel,
            desde: m.desde,
            email: Object.values(USUARIO_POR_PAPEL).find((u) => u.id === m.usuarioId)?.email ?? "",
          })),
      mudarPapel: async (escritorioId, usuarioId, papel) => {
        const alvo = dados.membros.find(
          (m) => m.escritorioId === escritorioId && m.usuarioId === usuarioId,
        );
        if (!alvo) return false;
        alvo.papel = papel;
        return true;
      },
      remover: async (escritorioId, usuarioId) => {
        const antes = dados.membros.length;
        dados.membros = dados.membros.filter(
          (m) => !(m.escritorioId === escritorioId && m.usuarioId === usuarioId),
        );
        return dados.membros.length < antes;
      },
      convites: async (escritorioId) =>
        dados.convites.filter((c) => c.escritorioId === escritorioId),
      convite: async (escritorioId, id) =>
        dados.convites.find((c) => c.escritorioId === escritorioId && c.id === id) ?? null,
      criarConvite: async (entrada) => {
        const convite = {
          id: novoId(),
          escritorioId: entrada.escritorioId,
          email: entrada.email,
          papel: entrada.papel,
          tokenHash: entrada.tokenHash,
          expiraEm: entrada.expiraEm.toISOString(),
          aceitoEm: null,
          canceladoEm: null,
        };
        dados.convites.push(convite);
        return convite;
      },
      trocarTokenDoConvite: async (id, tokenHash, expiraEm) => {
        const convite = dados.convites.find((c) => c.id === id);
        if (!convite) return false;
        convite.tokenHash = tokenHash;
        convite.expiraEm = expiraEm.toISOString();
        return true;
      },
      cancelarConvite: async (id, quando) => {
        const convite = dados.convites.find((c) => c.id === id);
        if (!convite) return false;
        convite.canceladoEm = quando.toISOString();
        return true;
      },
      aceitarConvite: async (token) => {
        const convite = dados.convites.find((c) => c.tokenHash === hashDoToken(token));
        const usuario = estado.usuario;
        if (!convite || !usuario) return null;
        const vencido = new Date(convite.expiraEm) < falsas.agora();
        if (convite.aceitoEm || convite.canceladoEm || vencido || convite.email !== usuario.email) {
          return null;
        }
        convite.aceitoEm = falsas.agora().toISOString();
        dados.membros.push({
          escritorioId: convite.escritorioId,
          usuarioId: usuario.id,
          nome: usuario.nome,
          papel: convite.papel,
          desde: convite.aceitoEm,
        });
        estado.escritorioId = convite.escritorioId;
        estado.papel = convite.papel;
        return convite.escritorioId;
      },
      conviteParaCadastro: async (token) => {
        const convite = conviteAberto(token);
        if (!convite) return null;
        return {
          escritorioNome: dados.escritorios.find((e) => e.id === convite.escritorioId)?.nome ?? "",
          email: convite.email,
          papel: convite.papel,
          expiraEm: convite.expiraEm,
          temConta: emailTemConta(convite.email),
        };
      },
      aceitarConviteDaContaNova: async (token, usuarioId) => {
        const convite = conviteAberto(token);
        const conta = contasNovas.find((c) => c.id === usuarioId);
        if (!convite || !conta || convite.email !== conta.email) return null;
        convite.aceitoEm = falsas.agora().toISOString();
        dados.membros.push({
          escritorioId: convite.escritorioId,
          usuarioId,
          nome: conta.nome,
          papel: convite.papel,
          desde: convite.aceitoEm,
        });
        estado.escritorioId = convite.escritorioId;
        estado.papel = convite.papel;
        return convite.escritorioId;
      },
    },
    clientes: {
      listar: async (escritorioId, f) => {
        const q = f.q?.toLowerCase();
        const todos = dados.clientes
          .filter((c) => c.escritorioId === escritorioId)
          .filter((c) => !f.situacao || c.situacao === f.situacao)
          .filter((c) => !f.regime || c.regime === f.regime)
          .filter((c) => !f.enquadramento || c.enquadramento === f.enquadramento)
          .filter((c) => !f.responsavel || c.responsavelId === f.responsavel)
          .filter(
            (c) =>
              !q || c.razaoSocial.toLowerCase().includes(q) || c.cnpj.toLowerCase().includes(q),
          );
        const inicio = (f.pagina - 1) * f.porPagina;
        return { itens: todos.slice(inicio, inicio + f.porPagina), total: todos.length };
      },
      obter: async (escritorioId, id) =>
        dados.clientes.find((c) => c.escritorioId === escritorioId && c.id === id) ?? null,
      criar: async (escritorioId, novo) => {
        if (dados.clientes.some((c) => c.escritorioId === escritorioId && c.cnpj === novo.cnpj)) {
          throw new ErroDeBanco("duplicado");
        }
        const cliente = {
          ...novo,
          id: novoId(),
          escritorioId,
          situacao: "ativo" as const,
          criadoEm: "2026-11-24T10:00:00.000Z",
          atualizadoEm: "2026-11-24T10:00:00.000Z",
        };
        dados.clientes.push(cliente);
        return cliente;
      },
      atualizar: async (escritorioId, id, campos) => {
        const atual = dados.clientes.find((c) => c.escritorioId === escritorioId && c.id === id);
        if (!atual) return null;
        const regimeAntes = atual.regime;
        Object.assign(atual, campos);
        // Imita o gatilho cliente_enquadramento do banco.
        if (campos.enquadramento !== undefined) {
          atual.regime = atual.enquadramento ? regimeDoEnquadramento(atual.enquadramento) : null;
        } else if (atual.regime !== regimeAntes) {
          atual.enquadramento = atual.regime ? enquadramentoPadrao(atual.regime) : null;
        }
        return atual;
      },
      excluir: async (escritorioId, id) => {
        const antes = dados.clientes.length;
        dados.clientes = dados.clientes.filter(
          (c) => !(c.escritorioId === escritorioId && c.id === id),
        );
        return dados.clientes.length < antes;
      },
      nomesDosMembros: async (escritorioId, ids) =>
        new Map(
          dados.membros
            .filter((m) => m.escritorioId === escritorioId && ids.includes(m.usuarioId))
            .map((m) => [m.usuarioId, m.nome]),
        ),
    },
    contatos: {
      listar: async (escritorioId, clienteId) =>
        dados.contatos.filter((c) => c.escritorioId === escritorioId && c.clienteId === clienteId),
      criar: async (escritorioId, clienteId, novo) => {
        const contato = { ...novo, id: novoId(), clienteId, escritorioId };
        dados.contatos.push(contato);
        return contato;
      },
      atualizar: async (escritorioId, clienteId, id, campos) => {
        const atual = dados.contatos.find(
          (c) => c.escritorioId === escritorioId && c.clienteId === clienteId && c.id === id,
        );
        if (!atual) return null;
        Object.assign(atual, campos);
        return atual;
      },
      excluir: async (escritorioId, clienteId, id) => {
        const antes = dados.contatos.length;
        dados.contatos = dados.contatos.filter(
          (c) => !(c.escritorioId === escritorioId && c.clienteId === clienteId && c.id === id),
        );
        return dados.contatos.length < antes;
      },
    },
    conta: {
      situacao: async () => plano.situacao,
      cabeNoPlano: async (escritorioId, o) => {
        if (o === "cnpj") {
          const ativos = dados.clientes.filter(
            (c) => c.escritorioId === escritorioId && c.situacao === "ativo",
          );
          return ativos.length + 1 <= plano.limiteCnpjs;
        }
        const abertos = dados.convites.filter(
          (c) =>
            c.escritorioId === escritorioId &&
            !c.aceitoEm &&
            !c.canceladoEm &&
            new Date(c.expiraEm) > falsas.agora(),
        );
        const pessoas = dados.membros.filter((m) => m.escritorioId === escritorioId).length;
        return plano.limitePessoas === null || pessoas + abertos.length + 1 <= plano.limitePessoas;
      },
    },
    cnpj: { consultar: vi.fn(async () => ({ situacao: "indisponivel" as const })) },
    email: {
      enviarConvite: async (convite) => {
        emailsEnviados.push(convite);
      },
    },
    consumirLimite: async (chave, maximo, janelaSegundos) => {
      const usado = (contadores.get(chave) ?? 0) + 1;
      contadores.set(chave, usado);
      return {
        permitido: usado <= maximo,
        restante: Math.max(0, maximo - usado),
        reiniciaEm: new Date(Date.parse("2026-11-24T12:00:00.000Z") + janelaSegundos * 1000),
      };
    },
    turnstile: vi.fn(async (token: string) => token === "turnstile-bom"),
    urlPublica: () => ORIGEM,
    conviteComLink: () => false,
    agora: () => new Date("2026-11-24T12:00:00.000Z"),
    novoToken: () => `token-de-teste-numero-${String(++ordemDoToken).padStart(4, "0")}-xxxxxxxx`,
    registrarLog: (linha) => {
      linhasDeLog.push(linha);
    },
  };
  return falsas;
}

/** Requisição de escrita como o navegador manda: com `Origin` da própria casa. */
export function requisicao(
  caminho: string,
  opcoes: { metodo?: string; corpo?: unknown; cabecalhos?: Record<string, string> } = {},
): Request {
  const metodo = opcoes.metodo ?? "GET";
  const temCorpo = opcoes.corpo !== undefined;
  const cabecalhos: Record<string, string> = {
    ...(metodo !== "GET" ? { origin: ORIGEM } : {}),
    ...(temCorpo ? { "content-type": "application/json" } : {}),
    ...opcoes.cabecalhos,
  };
  return new Request(`${ORIGEM}${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    ...(temCorpo ? { body: JSON.stringify(opcoes.corpo) } : {}),
  });
}

export const comParametros = (params: Record<string, string>) => ({
  params: Promise.resolve(params),
});
