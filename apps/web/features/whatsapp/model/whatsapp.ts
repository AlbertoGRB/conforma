import {
  atualizarWhatsappEntrada,
  testeWhatsappEntrada,
  type CanalMensagem,
  type ConfigWhatsapp,
  type QrCode,
  type SituacaoMensagem,
  type SituacaoWhatsapp,
  type TipoMensagem,
} from "@/shared/contratos/v1-whatsapp";
import { telefoneParaE164 } from "@/shared/lib/formatacao";

export type FiltrosDoHistorico = {
  canal?: CanalMensagem | undefined;
  situacao?: SituacaoMensagem | undefined;
  tipo?: TipoMensagem | undefined;
  pagina: number;
};

export const CHAVES_DO_WHATSAPP = {
  config: ["whatsapp", "config"] as const,
  qr: ["whatsapp", "qr"] as const,
  mensagens: (filtros: FiltrosDoHistorico) => ["whatsapp", "mensagens", filtros] as const,
};

export const ROTULO_DA_SITUACAO_DO_WHATSAPP: Record<SituacaoWhatsapp, string> = {
  desconectado: "Não conectado",
  aguardando_qr: "Aguardando a leitura do código",
  conectado: "Conectado",
  caiu: "Caiu",
};

export const TOM_DA_SITUACAO_DO_WHATSAPP: Record<
  SituacaoWhatsapp,
  "neutro" | "info" | "sucesso" | "atencao"
> = {
  desconectado: "neutro",
  aguardando_qr: "info",
  conectado: "sucesso",
  caiu: "atencao",
};

export const ROTULO_DO_CANAL: Record<CanalMensagem, string> = {
  whatsapp: "WhatsApp",
  email: "E-mail",
};

export const ROTULO_DO_TIPO: Record<TipoMensagem, string> = {
  aviso_cliente: "Aviso ao cliente",
  resumo_manha: "Resumo da manhã",
  pedido_notas: "Pedido de notas",
  alerta: "Alerta",
  teste: "Teste",
};

export const ROTULO_DA_SITUACAO_DA_MENSAGEM: Record<SituacaoMensagem, string> = {
  na_fila: "Na fila",
  enviada: "Enviada",
  entregue: "Entregue",
  lida: "Lida",
  falhou: "Falhou",
  caiu_para_email: "Caiu para e-mail",
  descartada: "Descartada",
};

export const TOM_DA_SITUACAO_DA_MENSAGEM: Record<
  SituacaoMensagem,
  "neutro" | "info" | "sucesso" | "atencao"
> = {
  na_fila: "neutro",
  enviada: "info",
  entregue: "sucesso",
  lida: "sucesso",
  falhou: "atencao",
  caiu_para_email: "atencao",
  descartada: "neutro",
};

export function temFiltro(filtros: FiltrosDoHistorico): boolean {
  return Boolean(filtros.canal || filtros.situacao || filtros.tipo);
}

export function paraQueryString(filtros: FiltrosDoHistorico): string {
  const params = new URLSearchParams();
  if (filtros.canal) params.set("canal", filtros.canal);
  if (filtros.situacao) params.set("situacao", filtros.situacao);
  if (filtros.tipo) params.set("tipo", filtros.tipo);
  if (filtros.pagina > 1) params.set("pagina", String(filtros.pagina));
  return params.toString();
}

/** O código vale até `expiraEm`; depois disso a tela para de perguntar e oferece outro. */
export function qrExpirou(qr: QrCode, agora: number): boolean {
  return new Date(qr.expiraEm).getTime() <= agora;
}

export type FormularioDaConfig = {
  tetoDiario: string;
  inicio: string;
  fim: string;
  respostaAutomatica: string;
  canalAtendimento: string;
};

export function formularioDaConfig(config: ConfigWhatsapp): FormularioDaConfig {
  return {
    tetoDiario: String(config.tetoDiario),
    inicio: config.janela.inicio,
    fim: config.janela.fim,
    respostaAutomatica: config.respostaAutomatica,
    canalAtendimento: config.canalAtendimento ?? "",
  };
}

export type ErrosDaConfig = Partial<
  Record<"tetoDiario" | "janela" | "respostaAutomatica" | "canalAtendimento", string>
>;

const MENSAGEM_DO_CAMPO: Record<keyof ErrosDaConfig, string> = {
  tetoDiario: "Informe um número inteiro de 1 a 150.",
  janela: "O início tem de ser antes do fim.",
  respostaAutomatica: "Escreva a resposta automática, com até 1.000 caracteres.",
  canalAtendimento: "Use até 300 caracteres.",
};

type CorpoDaConfig = NonNullable<ReturnType<typeof atualizarWhatsappEntrada.parse>>;

/** Confere o formulário com o mesmo schema do servidor e devolve o corpo ou o erro por campo. */
export function validarConfig(
  f: FormularioDaConfig,
): { corpo: CorpoDaConfig } | { erros: ErrosDaConfig } {
  const teto = f.tetoDiario.trim();
  const resultado = atualizarWhatsappEntrada.safeParse({
    // Campo vazio vira NaN de propósito: o schema recusa, e o erro cai no campo do teto.
    tetoDiario: teto === "" ? Number.NaN : Number(teto),
    janela: { inicio: f.inicio, fim: f.fim },
    respostaAutomatica: f.respostaAutomatica,
    canalAtendimento: f.canalAtendimento.trim() || null,
  });
  if (resultado.success) return { corpo: resultado.data };

  const erros: ErrosDaConfig = {};
  for (const problema of resultado.error.issues) {
    const campo = problema.path[0];
    if (
      campo === "janela" ||
      campo === "tetoDiario" ||
      campo === "respostaAutomatica" ||
      campo === "canalAtendimento"
    ) {
      erros[campo] = MENSAGEM_DO_CAMPO[campo];
    }
  }
  return { erros };
}

/** Aceita "(11) 91234-5678" ou "+55 11 91234-5678" e devolve E.164, ou nada se não for telefone. */
export function telefoneDoTeste(texto: string): string | null {
  const e164 = telefoneParaE164(texto);
  if (!e164) return null;
  return testeWhatsappEntrada.safeParse({ telefone: e164 }).success ? e164 : null;
}
