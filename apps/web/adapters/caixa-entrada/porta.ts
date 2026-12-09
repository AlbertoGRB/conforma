/**
 * Porta da caixa de entrada (spec 003). Trocar de provedor de e-mail é escrever outro adaptador que
 * devolva um `EmailRecebido`; o resto do servidor não sabe qual provedor está do outro lado.
 */
export type EmailRecebido = {
  idMensagem: string;
  /** Destinatário do envelope (quem recebeu de fato), não o cabeçalho To, que o remetente escreve. */
  para: string;
  remetenteMascarado: string;
  /** Só anexos .xml e .zip; o corpo do e-mail nunca sai do adaptador. */
  anexos: { nome: string; tipo: string; conteudo: Uint8Array }[];
};

export interface CaixaDeEntrada {
  /**
   * Confere a assinatura e o carimbo e abre o e-mail. `null` quando a assinatura ou o carimbo não
   * valem (o chamador responde 403). Lança `ErroPermanenteDoEmail` quando o e-mail é autêntico mas
   * não serve (MIME ilegível), para o chamador responder 2xx e o provedor não repetir.
   */
  validar(req: Request): Promise<EmailRecebido | null>;
}

export class ErroPermanenteDoEmail extends Error {
  readonly motivo: string;
  constructor(motivo: string) {
    super(`e-mail descartado: ${motivo}`);
    this.name = "ErroPermanenteDoEmail";
    this.motivo = motivo;
  }
}

/** Destinatário do envelope, que o Email Worker põe no cabeçalho e entra na assinatura. */
export const CABECALHO_DESTINATARIO_EMAIL = "x-conforma-para";
