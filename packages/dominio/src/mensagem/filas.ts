/**
 * Formato das mensagens que o web e o worker trocam pelas filas pgmq da spec 016.
 * Telefone só aparece em `telefone` e `de`, enquanto a mensagem espera na fila; nunca vai para log.
 */

/** Fila `mensagens`. */
export type MensagemDaFilaMensagens = {
  mensagemId: string;
  /** O que o chamador pediu; "auto" quando não disse. */
  preferencia?: "whatsapp" | "email" | "auto" | undefined;
  /** E.164. Só vem quando o destino é um telefone avulso (mensagem de teste e resposta automática). */
  telefone?: string | undefined;
};

/** Fila `whatsapp_eventos`: o webhook da Evolution já traduzido, sem o texto da mensagem recebida. */
export type EventoWhatsapp =
  | {
      tipo: "conexao";
      instancia: string;
      estado: "conectado" | "desconectado" | "aguardando_qr";
      /** Só dígitos, só quando o estado é "conectado": o worker guarda apenas a máscara. */
      numero?: string | undefined;
      idEvento: string;
    }
  | {
      tipo: "entrega";
      instancia: string;
      /** O id que a Evolution deu à mensagem enviada. */
      idMensagemExterno: string;
      situacao: "entregue" | "lida";
      idEvento: string;
    }
  | {
      tipo: "recebida";
      instancia: string;
      /** E.164 de quem escreveu. O conteúdo da mensagem é descartado no webhook. */
      de: string;
      idEvento: string;
    };
