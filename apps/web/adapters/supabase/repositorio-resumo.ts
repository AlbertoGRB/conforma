import type { FatosDoResumo } from "@conforma/dominio/resumo";
import type {
  CodigosDoResumo,
  DescadastroDoResumo,
  PreferenciaGravada,
  RepositorioDoResumo,
  ResultadoDaConfirmacao,
} from "@/server/resumo/portas";
import { clienteAdmin } from "./admin";
import { conferir, conferirExistente } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

type LinhaDaPreferencia = Database["public"]["Tables"]["preferencia_resumo"]["Row"];

/** Sem linha, vale o padrão da spec: e-mail ligado e WhatsApp desligado. */
const PADRAO: PreferenciaGravada = {
  emailLigado: true,
  whatsappTelefone: null,
  whatsappAceitoEm: null,
};

function paraPreferencia(linha: LinhaDaPreferencia): PreferenciaGravada {
  return {
    emailLigado: linha.email_ligado,
    whatsappTelefone: linha.whatsapp_telefone,
    whatsappAceitoEm: linha.whatsapp_aceite_em,
  };
}

export function criarRepositorioDoResumo(): RepositorioDoResumo {
  return {
    async fatosDeHoje(escritorioId) {
      const banco = await clienteDoServidor();
      const fatos = conferir(await banco.rpc("resumo_de_hoje", { p_escritorio: escritorioId }));
      return fatos as unknown as FatosDoResumo;
    },

    async textoDoDia(escritorioId, usuarioId, dia) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("resumo_da_manha")
          .select("texto, origem_texto, criado_em")
          .eq("escritorio_id", escritorioId)
          .eq("usuario_id", usuarioId)
          .eq("dia", dia)
          .maybeSingle(),
      );
      // O texto some depois de 90 dias (retenção); sem texto, a tela mostra só a lista.
      if (!linha || linha.texto === null) return null;
      return {
        texto: linha.texto,
        origem: linha.origem_texto === "ia" ? "ia" : "reserva",
        criadoEm: linha.criado_em,
      };
    },

    async preferencia(escritorioId, usuarioId) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("preferencia_resumo")
          .select("*")
          .eq("escritorio_id", escritorioId)
          .eq("usuario_id", usuarioId)
          .maybeSingle(),
      );
      return linha ? paraPreferencia(linha) : PADRAO;
    },

    async salvarPreferencia(escritorioId, campos) {
      const banco = await clienteDoServidor();
      const linha = conferirExistente(
        await banco.rpc("salvar_preferencia_do_resumo", {
          p_escritorio: escritorioId,
          p_email_ligado: campos.emailLigado,
          p_retirar_whatsapp: campos.retirarWhatsapp,
        }),
      );
      return paraPreferencia(linha);
    },
  };
}

const RESULTADOS: readonly ResultadoDaConfirmacao[] = [
  "confirmado",
  "invalido",
  "expirado",
  "esgotado",
  "sem_pedido",
];

/** A confirmação do número roda só com service_role: a pessoa nunca chama estas funções direto. */
export function criarCodigosDoResumo(): CodigosDoResumo {
  return {
    async guardar({ escritorioId, usuarioId, telefone, codigoHash, validadeMinutos }) {
      const resposta = await clienteAdmin().rpc("guardar_codigo_do_resumo", {
        p_escritorio: escritorioId,
        p_usuario: usuarioId,
        p_telefone: telefone,
        p_codigo_hash: codigoHash,
        p_validade_minutos: validadeMinutos,
      });
      return conferir(resposta) === true;
    },

    async ligarAMensagem(escritorioId, usuarioId, mensagemId) {
      const resposta = await clienteAdmin().rpc("ligar_codigo_do_resumo_a_mensagem", {
        p_escritorio: escritorioId,
        p_usuario: usuarioId,
        p_mensagem: mensagemId,
      });
      return conferir(resposta) === true;
    },

    async confirmar(escritorioId, usuarioId, codigoHash) {
      const resposta = await clienteAdmin().rpc("confirmar_telefone_do_resumo", {
        p_escritorio: escritorioId,
        p_usuario: usuarioId,
        p_codigo_hash: codigoHash,
      });
      const resultado = conferir(resposta);
      const conhecido = RESULTADOS.find((r) => r === resultado);
      if (!conhecido) throw new Error("confirmação do número devolveu resposta desconhecida");
      return conhecido;
    },
  };
}

export function criarDescadastroDoResumo(): DescadastroDoResumo {
  return {
    async descadastrar(tokenHash) {
      const resposta = await clienteAdmin().rpc("descadastrar_do_resumo", {
        p_token_hash: tokenHash,
      });
      return conferir(resposta) === true;
    },
  };
}
