import type { FatosDoResumo } from "@conforma/dominio/resumo";
import type { PreferenciaDoResumo, TextoDoResumo } from "@/shared/contratos/v1-resumo";

/** O que o banco sabe da preferência; a tela soma o estado do WhatsApp do escritório. */
export type PreferenciaGravada = Omit<PreferenciaDoResumo, "whatsappDoEscritorioConectado">;

/** O que as telas do resumo leem e a pessoa muda: sempre com a sessão dela, então o RLS vale. */
export interface RepositorioDoResumo {
  /** Os fatos de hoje da pessoa logada, já no escopo do papel dela. */
  fatosDeHoje(escritorioId: string): Promise<FatosDoResumo>;
  /** O texto escrito para a pessoa neste dia, se já houve resumo. */
  textoDoDia(escritorioId: string, usuarioId: string, dia: string): Promise<TextoDoResumo | null>;
  preferencia(escritorioId: string, usuarioId: string): Promise<PreferenciaGravada>;
  /** O número não entra por aqui: a pessoa só liga o e-mail e retira o número. */
  salvarPreferencia(
    escritorioId: string,
    campos: { emailLigado: boolean; retirarWhatsapp: boolean },
  ): Promise<PreferenciaGravada>;
}

export type ResultadoDaConfirmacao =
  "confirmado" | "invalido" | "expirado" | "esgotado" | "sem_pedido";

/** A confirmação do número: só o servidor, com service_role, e só o hash do código vai ao banco. */
export interface CodigosDoResumo {
  /** Guarda o pedido (troca o anterior) e desconfirma um número diferente. `false` se não é membro. */
  guardar(entrada: {
    escritorioId: string;
    usuarioId: string;
    telefone: string;
    codigoHash: string;
    validadeMinutos: number;
  }): Promise<boolean>;
  /** Liga o pedido à mensagem que levou o código, para o texto dela ser apagado na confirmação. */
  ligarAMensagem(escritorioId: string, usuarioId: string, mensagemId: string): Promise<boolean>;
  confirmar(
    escritorioId: string,
    usuarioId: string,
    codigoHash: string,
  ): Promise<ResultadoDaConfirmacao>;
}

/** O link do e-mail não tem sessão: só o servidor, com service_role, gasta o token. */
export interface DescadastroDoResumo {
  descadastrar(tokenHash: string): Promise<boolean>;
}

export type DependenciasDoResumo = {
  repositorio: RepositorioDoResumo;
  codigos: CodigosDoResumo;
  descadastro: DescadastroDoResumo;
  /** Seis dígitos, de fonte criptográfica. */
  novoCodigo: () => string;
  agora: () => Date;
};
