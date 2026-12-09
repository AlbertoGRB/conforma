import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import {
  RecusaDoAviso,
  type AvisoComTextoDoBanco,
  type ContextoDoAviso,
  type DependenciasDoAviso,
  type NovoAviso,
} from "../portas";

export const CLIENTE = "cccccccc-cccc-4ccc-8ccc-000000000001";
export const CONTATO = "c1c1c1c1-c1c1-41c1-81c1-000000000001";
export const CAUSA = "eeeeeeee-eeee-4eee-8eee-000000000001";
export const CAUSA_2 = "eeeeeeee-eeee-4eee-8eee-000000000002";
export const NOTA = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
export const AVISO = "a0a0a0a0-a0a0-40a0-80a0-000000000001";

export type FalsasDoAviso = DependenciasDoAviso & {
  estado: {
    contexto: ContextoDoAviso | null;
    dadosDaNota: DadosDaNota | null;
    cpfRegistrado: boolean;
    criados: NovoAviso[];
    recusarNaCriacao: RecusaDoAviso | null;
    avisadas: number;
    aviso: AvisoComTextoDoBanco | null;
  };
};

export const contextoPadrao = (): ContextoDoAviso => ({
  escritorioId: "00000000-0000-4000-8000-0000000000e1",
  cliente: { id: CLIENTE, nome: "Ponte Alta", situacao: "ativo" },
  escritorio: { nome: "Contábil Aurora" },
  contato: {
    id: CONTATO,
    nome: "Marina Fictícia",
    recebeAvisos: true,
    temTelefone: true,
    temEmail: true,
    canalPreferido: null,
  },
  whatsapp: { conectado: true, canalDeAtendimento: "atendimento@aurora.test" },
  itens: [
    {
      causaId: CAUSA,
      codigo: "classificacao_incompativel",
      notasTotal: 2,
      notas: [
        { id: NOTA, modelo: "nfe", numero: "18204" },
        { id: "aaaaaaaa-aaaa-4aaa-8aaa-000000000002", modelo: "nfe", numero: "18211" },
      ],
      pendenciasAbertas: 2,
      valorEmJogo: "1625.27",
      ncm: "73181500",
      nbs: null,
      descricao: "Caixa de parafusos sextavados",
    },
  ],
});

export function criarFalsasDoAviso(): FalsasDoAviso {
  const estado: FalsasDoAviso["estado"] = {
    contexto: contextoPadrao(),
    dadosDaNota: null,
    cpfRegistrado: false,
    criados: [],
    recusarNaCriacao: null,
    avisadas: 0,
    aviso: null,
  };
  return {
    estado,
    repositorio: {
      dadosDaNota: async () => estado.dadosDaNota,
      registrarCpfExibido: async () => {
        estado.cpfRegistrado = true;
        return true;
      },
      contexto: async () => estado.contexto,
      avisadasRecentemente: async () => estado.avisadas,
      criar: async (aviso) => {
        if (estado.recusarNaCriacao) throw estado.recusarNaCriacao;
        const repetido = estado.criados.find((c) => c.idRequisicao === aviso.idRequisicao);
        if (!repetido) estado.criados.push(aviso);
        return AVISO;
      },
      listar: async () => ({
        total: estado.aviso ? 1 : 0,
        itens: estado.aviso ? [estado.aviso] : [],
      }),
      detalhe: async (id) => (estado.aviso && id === AVISO ? estado.aviso : null),
    },
  };
}

export const avisoDoBanco = (extra: Partial<AvisoComTextoDoBanco> = {}): AvisoComTextoDoBanco => ({
  id: AVISO,
  clienteId: CLIENTE,
  clienteNome: "Ponte Alta",
  contatoId: CONTATO,
  contatoNome: "Marina Fictícia",
  situacao: "pedido",
  motivoDaFalha: null,
  canalPedido: "whatsapp",
  canal: null,
  destinoMascarado: null,
  origemDoTexto: "ia",
  editado: false,
  modelo: null,
  itens: [{ causaId: CAUSA, codigo: "classificacao_incompativel", notasTotal: 2, escopo: "causa" }],
  pedidoPor: { usuarioId: "u1", nome: "Marina" },
  criadoEm: "2026-11-25T12:00:00.000Z",
  agendadaPara: null,
  enviadaEm: null,
  texto: "Texto do aviso",
  ...extra,
});
