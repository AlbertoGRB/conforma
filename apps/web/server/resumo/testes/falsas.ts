import type { FatosDoResumo } from "@conforma/dominio/resumo";
import type { TextoDoResumo } from "@/shared/contratos/v1-resumo";
import type { DependenciasDoResumo, PreferenciaGravada, ResultadoDaConfirmacao } from "../portas";

export const AGORA_DO_RESUMO = new Date("2026-12-03T13:00:00.000Z"); // 10h em Brasília

export const FATOS_VAZIOS: FatosDoResumo = {
  dia: "2026-12-03",
  pendenciasNovas: { bloqueia: 0, corrigir: 0, revisar: 0 },
  causas: [],
  notasFaltando: 0,
  clientesSemNota: 0,
  avisosQueFalharam: 0,
  conta: null,
};

export type FalsasDoResumo = DependenciasDoResumo & {
  estado: {
    fatos: FatosDoResumo;
    texto: TextoDoResumo | null;
    preferencia: PreferenciaGravada;
    salvas: { emailLigado: boolean; retirarWhatsapp: boolean }[];
    /** O pedido de código que espera confirmação, por pessoa. */
    pedidos: Map<
      string,
      {
        telefone: string;
        codigoHash: string;
        tentativas: number;
        mensagemId: string | null;
        validadeMinutos: number;
      }
    >;
    /** Liga para o próximo `confirmar` responder que o pedido venceu. */
    pedidoVencido: boolean;
    /** O código que `novoCodigo` entrega, para o teste saber qual chegou no WhatsApp. */
    proximoCodigo: string;
    /** Hashes de token que ainda valem; gastar tira da lista. */
    tokensValidos: Set<string>;
    descadastrados: string[];
  };
};

/** O resumo em memória, sem banco: serve aos testes de rota. */
export function criarFalsasDoResumo(): FalsasDoResumo {
  const estado: FalsasDoResumo["estado"] = {
    fatos: FATOS_VAZIOS,
    texto: null,
    preferencia: { emailLigado: true, whatsappTelefone: null, whatsappAceitoEm: null },
    salvas: [],
    pedidos: new Map(),
    pedidoVencido: false,
    proximoCodigo: "482916",
    tokensValidos: new Set(),
    descadastrados: [],
  };
  return {
    estado,
    agora: () => AGORA_DO_RESUMO,
    novoCodigo: () => estado.proximoCodigo,
    repositorio: {
      fatosDeHoje: async () => estado.fatos,
      textoDoDia: async () => estado.texto,
      preferencia: async () => estado.preferencia,
      salvarPreferencia: async (_escritorioId, campos) => {
        estado.salvas.push(campos);
        estado.preferencia = {
          emailLigado: campos.emailLigado,
          whatsappTelefone: campos.retirarWhatsapp ? null : estado.preferencia.whatsappTelefone,
          whatsappAceitoEm: campos.retirarWhatsapp ? null : estado.preferencia.whatsappAceitoEm,
        };
        return estado.preferencia;
      },
    },
    codigos: {
      async guardar({ escritorioId, usuarioId, telefone, codigoHash, validadeMinutos }) {
        if (estado.preferencia.whatsappTelefone !== telefone) {
          estado.preferencia = {
            ...estado.preferencia,
            whatsappTelefone: null,
            whatsappAceitoEm: null,
          };
        }
        estado.pedidos.set(`${escritorioId}:${usuarioId}`, {
          telefone,
          codigoHash,
          tentativas: 0,
          mensagemId: null,
          validadeMinutos,
        });
        return true;
      },
      async ligarAMensagem(escritorioId, usuarioId, mensagemId) {
        const pedido = estado.pedidos.get(`${escritorioId}:${usuarioId}`);
        if (!pedido) return false;
        pedido.mensagemId = mensagemId;
        return true;
      },
      async confirmar(escritorioId, usuarioId, codigoHash): Promise<ResultadoDaConfirmacao> {
        const chave = `${escritorioId}:${usuarioId}`;
        const pedido = estado.pedidos.get(chave);
        if (!pedido) return "sem_pedido";
        if (estado.pedidoVencido) {
          estado.pedidos.delete(chave);
          return "expirado";
        }
        if (pedido.tentativas >= 5) return "esgotado";
        if (pedido.codigoHash !== codigoHash) {
          pedido.tentativas += 1;
          return pedido.tentativas >= 5 ? "esgotado" : "invalido";
        }
        estado.pedidos.delete(chave);
        estado.preferencia = {
          ...estado.preferencia,
          whatsappTelefone: pedido.telefone,
          whatsappAceitoEm: AGORA_DO_RESUMO.toISOString(),
        };
        return "confirmado";
      },
    },
    descadastro: {
      descadastrar: async (hash) => {
        if (!estado.tokensValidos.delete(hash)) return false;
        estado.descadastrados.push(hash);
        return true;
      },
    },
  };
}
