/** O que o módulo de mensagens precisa do banco, do e-mail e do WhatsApp. Os testes trocam tudo por falsos. */
import type { CanalMensagem, CanalWhatsApp, TipoMensagem } from "@conforma/dominio/mensagem";
import type { SituacaoConta } from "@conforma/dominio/plano";

export type SituacaoDaMensagem =
  "na_fila" | "enviada" | "entregue" | "lida" | "falhou" | "caiu_para_email" | "descartada";
export type SituacaoDoNumero = "desconectado" | "aguardando_qr" | "conectado" | "caiu";

export type LinhaDeMensagem = {
  id: string;
  escritorioId: string;
  tipo: TipoMensagem;
  canal: CanalMensagem | null;
  contatoId: string | null;
  membroUsuarioId: string | null;
  destinoMascarado: string;
  destinoHash: string;
  chaveDeduplicacao: string;
  assunto: string | null;
  texto: string | null;
  situacao: SituacaoDaMensagem;
  /** Código curto do motivo (nunca texto livre, nunca dado pessoal). */
  erro: string | null;
  agendadaPara: Date;
  criadaEm: Date;
  enviadaEm: Date | null;
};

export type NovaMensagem = Omit<LinhaDeMensagem, "id" | "criadaEm" | "enviadaEm">;

export type CamposDaMensagem = Partial<
  Pick<LinhaDeMensagem, "canal" | "situacao" | "erro" | "agendadaPara" | "enviadaEm"> & {
    idExterno: string;
  }
>;

export type ConfigDoNumero = {
  escritorioId: string;
  instancia: string;
  situacao: SituacaoDoNumero;
  numeroMascarado: string | null;
  tetoDiario: number;
  janelaInicio: string;
  janelaFim: string;
  respostaAutomatica: string;
  canalAtendimento: string | null;
  caiuEm: Date | null;
  alertadoEm: Date | null;
  atualizadoEm: Date;
};

export type CamposDoNumero = Partial<
  Pick<ConfigDoNumero, "situacao" | "numeroMascarado" | "caiuEm" | "alertadoEm">
>;

export type ContatoDoBanco = {
  telefone: string | null;
  email: string | null;
  canalPreferido: CanalMensagem | null;
  recebeAvisos: boolean;
};

export interface RepositorioMensagens {
  gravar(nova: NovaMensagem): Promise<LinhaDeMensagem>;
  obter(id: string): Promise<LinhaDeMensagem | null>;
  atualizar(id: string, campos: CamposDaMensagem): Promise<void>;
  /** Existe outra mensagem igual (mesmo destino e chave) nas 24 h anteriores, criada antes desta? */
  existeIgualAnterior(mensagem: LinhaDeMensagem): Promise<boolean>;
  existeResposta(
    escritorioId: string,
    destinoHash: string,
    chave: string,
    desde: Date,
  ): Promise<boolean>;
  porIdExterno(escritorioId: string, idExterno: string): Promise<LinhaDeMensagem | null>;

  contato(escritorioId: string, contatoId: string): Promise<ContatoDoBanco | null>;
  emailDoMembro(escritorioId: string, usuarioId: string): Promise<string | null>;
  /** O que a pessoa ligou no resumo da manhã (013); nulo se ela não é do escritório. */
  canaisDoResumo(
    escritorioId: string,
    usuarioId: string,
  ): Promise<{ email: string | null; telefone: string | null } | null>;
  donosDoEscritorio(escritorioId: string): Promise<string[]>;
  /** Situação da conta no plano; `null` se o escritório ainda não tem assinatura gravada. */
  situacaoDaConta(escritorioId: string): Promise<SituacaoConta | null>;

  configuracao(escritorioId: string): Promise<ConfigDoNumero | null>;
  configuracaoDaInstancia(instancia: string): Promise<ConfigDoNumero | null>;
  numerosParaConferir(): Promise<ConfigDoNumero[]>;
  atualizarNumero(escritorioId: string, campos: CamposDoNumero): Promise<void>;

  /** WhatsApp na fila ou enviado com horário dentro de [de, ate): o que já está reservado para o dia. */
  reservadasNoDia(escritorioId: string, de: Date, ate: Date): Promise<number>;
  /** WhatsApp realmente enviado dentro de [de, ate). */
  enviadasNoDia(escritorioId: string, de: Date, ate: Date): Promise<number>;
  /** O último horário reservado ou usado por uma mensagem de WhatsApp do escritório. */
  ultimaReserva(escritorioId: string): Promise<Date | null>;
  ultimoEnvio(escritorioId: string): Promise<Date | null>;

  apagarTextoAntigo(dias: number): Promise<number>;
  /** Apaga do arquivo das filas lotes, analises, cobranca e rotinas o que tem mais de `dias` dias. */
  limparArquivoDasFilas(dias: number): Promise<number>;
}

export interface EnviadorDeEmail {
  enviar(email: { para: string; assunto: string; texto: string }): Promise<void>;
}

export type DependenciasDeMensagens = {
  repo: RepositorioMensagens;
  /** Criado só na primeira vez que alguém precisa do WhatsApp. */
  canal: () => CanalWhatsApp;
  email: () => EnviadorDeEmail;
  aleatorio: () => number;
  /** `DESTINO_HASH_SEGREDO`: a chave do HMAC do destino da mensagem. */
  segredoDoDestino: string;
};

export { FUSO_DO_ESCRITORIO } from "@conforma/dominio/mensagem";
/** Pausa mínima entre dois envios reais; o espaçamento de 20 a 45 s já foi reservado ao enfileirar. */
export const INTERVALO_MINIMO_NO_ENVIO_SEGUNDOS = 15;
/** Quantas vezes uma mensagem tenta o WhatsApp (ou o SMTP) antes de cair para o e-mail ou falhar. */
export const TENTATIVAS_ANTES_DE_DESISTIR = 4;
export const HORAS_ENTRE_ALERTAS = 6;
