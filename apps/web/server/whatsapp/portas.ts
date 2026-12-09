import type { CanalWhatsApp } from "@conforma/dominio/mensagem";
import type {
  CanalMensagem,
  SituacaoMensagem,
  SituacaoWhatsapp,
  TipoMensagem,
} from "@/shared/contratos/v1-whatsapp";

/** A configuração que a tela enxerga: nunca traz o nome da instância nem o segredo. */
export type ConfigLinha = {
  situacao: SituacaoWhatsapp;
  numeroMascarado: string | null;
  tetoDiario: number;
  janelaInicio: string;
  janelaFim: string;
  respostaAutomatica: string;
  canalAtendimento: string | null;
};
export type CamposDeConfig = Partial<{
  tetoDiario: number;
  janelaInicio: string;
  janelaFim: string;
  respostaAutomatica: string;
  canalAtendimento: string | null;
}>;

export type InstanciaLinha = { instancia: string; situacao: SituacaoWhatsapp };

export type MensagemLinha = {
  id: string;
  tipo: TipoMensagem;
  canal: CanalMensagem | null;
  destinoMascarado: string;
  situacao: SituacaoMensagem;
  criadaEm: string;
  enviadaEm: string | null;
};
export type FiltrosDeMensagens = {
  canal?: CanalMensagem | undefined;
  situacao?: SituacaoMensagem | undefined;
  tipo?: TipoMensagem | undefined;
  pagina: number;
  porPagina: number;
};

export type MensagemDeTeste = {
  destinoMascarado: string;
  destinoHash: string;
  chaveDeduplicacao: string;
  texto: string;
  agendadaPara: Date;
};

export interface RepositorioWhatsapp {
  /** Com a sessão da pessoa: o RLS decide. */
  configuracao(escritorioId: string): Promise<ConfigLinha | null>;
  atualizarConfiguracao(escritorioId: string, campos: CamposDeConfig): Promise<ConfigLinha | null>;
  mensagens(
    escritorioId: string,
    filtros: FiltrosDeMensagens,
  ): Promise<{ itens: MensagemLinha[]; total: number }>;

  /** Daqui para baixo é o servidor agindo em nome do sistema (service_role). */
  instancia(escritorioId: string): Promise<InstanciaLinha | null>;
  /** Cria ou troca a instância do escritório e guarda o segredo no Vault. */
  prepararInstancia(entrada: {
    escritorioId: string;
    instancia: string;
    segredo: string;
    confirmouEm: Date;
  }): Promise<void>;
  /** Volta o número para "desconectado" e apaga o segredo do Vault. */
  limparInstancia(escritorioId: string): Promise<void>;
  enviadasNoDia(escritorioId: string, de: Date, ate: Date): Promise<number>;
  gravarTeste(escritorioId: string, mensagem: MensagemDeTeste): Promise<string>;
  /** O JSON guardado no Vault: `{ token, segredo }`. */
  segredoDaInstancia(instancia: string): Promise<{ escritorioId: string; segredo: string } | null>;
}

export type FilaDoWhatsapp = "mensagens" | "whatsapp_eventos";
export interface PortaFilas {
  enviar(
    fila: FilaDoWhatsapp,
    mensagem: Record<string, unknown>,
    atrasoSegundos?: number,
  ): Promise<void>;
}

export type DependenciasDaWhatsapp = {
  repositorio: RepositorioWhatsapp;
  canal: CanalWhatsApp;
  filas: PortaFilas;
  novoSegredo: () => string;
  novoNomeDeInstancia: () => string;
  /** `DESTINO_HASH_SEGREDO`: a chave do HMAC do destino da mensagem. */
  segredoDoDestino: string;
};
