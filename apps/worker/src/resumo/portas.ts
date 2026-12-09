import type { FatosDoResumo, PapelDoResumo } from "@conforma/dominio/resumo";
import type {
  Marcador,
  PedidoDeTexto,
  TextoRedigido,
  ValorMarcador,
} from "@conforma/dominio/redacao";

export type DestinatarioDoResumo = {
  escritorioId: string;
  usuarioId: string;
  papel: PapelDoResumo;
  emailLigado: boolean;
  whatsappLigado: boolean;
  /** Já gravado, mas ainda sem mensagem: uma tentativa anterior parou no meio. */
  resumoGravado: { id: string; texto: string } | null;
};

export type ResumoParaGravar = {
  escritorioId: string;
  usuarioId: string;
  dia: string;
  texto: string;
  origem: "ia" | "reserva";
  modelo: string | null;
  motivo: string | null;
};

/** O que o worker lê e grava do resumo da manhã (013); tudo por funções do banco, só com service_role. */
export interface RepositorioDoResumo {
  /** Membros de contas que funcionam, sem resumo já enviado no dia. */
  destinatarios(dia: string): Promise<DestinatarioDoResumo[]>;
  fatos(escritorioId: string, usuarioId: string, dia: string): Promise<FatosDoResumo | null>;
  /** Uma linha por pessoa e dia: gravar de novo devolve a mesma. */
  gravar(resumo: ResumoParaGravar): Promise<string>;
  ligarAMensagem(resumoId: string, mensagemId: string): Promise<boolean>;
  criarDescadastro(
    escritorioId: string,
    usuarioId: string,
    tokenHash: string,
    validadeDias: number,
  ): Promise<boolean>;
  apagarAntigos(dias: number): Promise<number>;
}

export type DependenciasDoResumo = {
  repo: RepositorioDoResumo;
  /** A 017 com todas as guardas: cai no texto de reserva sozinha e nunca falha por causa da IA. */
  redigir(
    pedido: PedidoDeTexto,
    valores: Record<Marcador, ValorMarcador>,
    escritorioId: string,
  ): Promise<TextoRedigido>;
  /** Endereço público do web, sem barra no fim. */
  urlPublica: () => string;
  novoToken: () => string;
  hashDoToken: (token: string) => string;
};
