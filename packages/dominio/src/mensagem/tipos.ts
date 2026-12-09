/**
 * Contrato congelado do Mensageiro (spec 016): a fila única de saída. As outras features só
 * enfileiram; o worker decide o canal e aplica teto, intervalo, janela e deduplicação.
 */
export type TipoMensagem = "aviso_cliente" | "resumo_manha" | "pedido_notas" | "alerta" | "teste";
export type CanalMensagem = "whatsapp" | "email";

export type MensagemNova = {
  escritorioId: string;
  tipo: TipoMensagem;
  destino: { contatoId: string } | { membroUsuarioId: string } | { telefoneTeste: string };
  preferencia: CanalMensagem | "auto";
  /** Assunto do e-mail. */
  assunto: string;
  /** Já com os valores preenchidos; nunca leva CPF, dado de saúde nem chave de acesso inteira. */
  texto: string;
  /** A mesma chave para o mesmo destino em 24 h sai uma vez só. */
  chaveDeduplicacao: string;
};

export interface Mensageiro {
  enfileirar(m: MensagemNova): Promise<{ mensagemId: string }>;
}

export type ConfigDeJanela = { janelaInicio: string; janelaFim: string; fuso: string };
export type ContatoParaCanal = {
  telefone: string | null;
  email: string | null;
  canalPreferido: CanalMensagem | null;
};

/** Assinaturas congeladas; a implementação fica nesta pasta e sai pelo `index.ts`. */
export type ProximoHorario = (
  agora: Date,
  cfg: ConfigDeJanela,
  enviadasHoje: number,
  teto: number,
  ultimoEnvio: Date | null,
) => Date;
export type EscolherCanal = (
  contato: ContatoParaCanal,
  whatsapp: "conectado" | "outro",
  preferencia: CanalMensagem | "auto",
) => CanalMensagem | null;
/** +55 11 9••••-1234 */
export type MascararTelefone = (e164: string) => string;
