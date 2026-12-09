/**
 * Os números das specs ficam só aqui: mudar um limite não mexe em nenhuma rota.
 * - `pessoa`, `escritorio` e `ip`: o `definirRota` aplica sozinho;
 * - `email` e `manual`: a chave só existe depois da validação (e-mail, link, instância),
 *   então o handler ou o serviço chama `limitarTaxa(regra, chave)`.
 */
export type ChaveDoLimite = "pessoa" | "escritorio" | "ip" | "email" | "manual";

export type RegraDeLimite = {
  chave: ChaveDoLimite;
  maximo: number;
  janelaSegundos: number;
};

const MINUTO = 60;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

export const LIMITES = {
  leitura: { chave: "pessoa", maximo: 300, janelaSegundos: MINUTO },
  escrita: { chave: "pessoa", maximo: 60, janelaSegundos: MINUTO },
  escritorio: { chave: "escritorio", maximo: 1000, janelaSegundos: MINUTO },
  cnpj: { chave: "escritorio", maximo: 30, janelaSegundos: MINUTO },
  entrar: { chave: "ip", maximo: 10, janelaSegundos: 15 * MINUTO },
  entrar_email: { chave: "email", maximo: 5, janelaSegundos: 15 * MINUTO },
  criar_conta: { chave: "ip", maximo: 5, janelaSegundos: HORA },
  esqueci_senha: { chave: "ip", maximo: 5, janelaSegundos: HORA },
  esqueci_senha_email: { chave: "email", maximo: 5, janelaSegundos: HORA },
  convite: { chave: "escritorio", maximo: 50, janelaSegundos: DIA },
  callback_auth: { chave: "ip", maximo: 30, janelaSegundos: HORA },
  aceitar_convite: { chave: "ip", maximo: 20, janelaSegundos: HORA },
  // Cadastro pelo link do convite: o escritório pode convidar várias pessoas da mesma rede.
  consultar_convite: { chave: "ip", maximo: 60, janelaSegundos: HORA },
  conta_pelo_convite: { chave: "ip", maximo: 20, janelaSegundos: HORA },
  // 003 · Entrada de notas
  lote: { chave: "escritorio", maximo: 30, janelaSegundos: HORA },
  /** Cota própria do e-mail de entrada: um e-mail em loop não gasta a cota de upload da equipe. */
  lote_email: { chave: "escritorio", maximo: 60, janelaSegundos: HORA },
  envio_ip: { chave: "ip", maximo: 20, janelaSegundos: HORA },
  /** Por link de envio; o serviço consome um por arquivo recebido. */
  envio_link: { chave: "manual", maximo: 500, janelaSegundos: DIA },
  // Os três webhooks limitam por IP, antes da autenticação: um contador global deixaria um anônimo
  // esgotar a cota de todos e o Email Worker, o Asaas e a Evolution passariam a receber 429.
  webhook_email: { chave: "ip", maximo: 600, janelaSegundos: MINUTO },
  // 008 · Planos e cobrança
  webhook_asaas: { chave: "ip", maximo: 300, janelaSegundos: MINUTO },
  // 016 · WhatsApp de avisos
  whatsapp_teste: { chave: "escritorio", maximo: 3, janelaSegundos: DIA },
  webhook_whatsapp: { chave: "ip", maximo: 600, janelaSegundos: MINUTO },
  // 017 · IA redatora: chamada de servidor, por escritório
  ia: { chave: "manual", maximo: 60, janelaSegundos: MINUTO },
  // 013 · Resumo da manhã: o link do e-mail não tem sessão
  descadastro: { chave: "ip", maximo: 20, janelaSegundos: HORA },
  // Pedir código de confirmação do número de WhatsApp: cada pedido manda uma mensagem a um número de fora
  codigo_resumo: { chave: "pessoa", maximo: 5, janelaSegundos: HORA },
  // 004 · Análise de notas
  reanalise: { chave: "escritorio", maximo: 6, janelaSegundos: HORA },
  busca_de_nota: { chave: "pessoa", maximo: 60, janelaSegundos: MINUTO },
  // 006 · Detalhe da nota e aviso ao cliente
  rascunho_de_aviso: { chave: "pessoa", maximo: 20, janelaSegundos: MINUTO },
  aviso: { chave: "escritorio", maximo: 100, janelaSegundos: HORA },
  // 007 · Relatório do cliente
  relatorio_criar: { chave: "escritorio", maximo: 120, janelaSegundos: HORA }, // cada rascunho lê a 004 e pede um texto à IA
  relatorio_gerar: { chave: "escritorio", maximo: 60, janelaSegundos: HORA },
  relatorio_baixar: { chave: "pessoa", maximo: 30, janelaSegundos: MINUTO },
  // 020 · Exportação de dados do escritório: cada pedido gera um ZIP inteiro no worker
  exportacao_criar: { chave: "escritorio", maximo: 3, janelaSegundos: DIA },
  exportacao_baixar: { chave: "pessoa", maximo: 30, janelaSegundos: MINUTO },
  // 019 · Assistente de uso: a IA ainda passa pelo limite `ia` do escritório
  ajuda: { chave: "pessoa", maximo: 20, janelaSegundos: MINUTO },
  // 009 · Ferramentas grátis: consulta pública, sem sessão
  ferramentas: { chave: "ip", maximo: 30, janelaSegundos: MINUTO },
} as const satisfies Record<string, RegraDeLimite>;

export type NomeRegra = keyof typeof LIMITES;
