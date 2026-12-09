/** Porta do canal de WhatsApp (spec 016). A Evolution API é a implementação de hoje; a Cloud API da Meta é o plano B. */
export interface CanalWhatsApp {
  criarInstancia(
    nome: string,
    webhook: { url: string; segredo: string },
  ): Promise<{ token: string }>;
  qrCode(instancia: string): Promise<{ qr: string; expiraEm: string } | { conectado: true }>;
  situacao(instancia: string): Promise<"conectado" | "desconectado" | "aguardando_qr">;
  enviarTexto(
    instancia: string,
    telefoneE164: string,
    texto: string,
  ): Promise<{ idMensagem: string }>;
  desconectar(instancia: string): Promise<void>;
}

/**
 * Por que a chamada falhou, sem nunca carregar telefone ou texto:
 * `indisponivel` (rede, timeout, 5xx) vale tentar de novo; os outros não.
 */
export type TipoErroDoCanal = "indisponivel" | "nao_autorizado" | "nao_encontrado" | "recusado";
