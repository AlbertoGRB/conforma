/**
 * Manual de uso do Conforma (spec 019). É a fonte do painel "Como usar esta tela", do tour do
 * primeiro acesso, das respostas prontas e do que o assistente sabe sobre o produto. O texto
 * daqui é confiável: é escrito por nós, nunca vem de cliente nem de nota.
 */
export const TELAS = [
  "painel",
  "resumo",
  "clientes",
  "cliente-novo",
  "cliente",
  "aviso",
  "nota",
  "pendencias",
  "importar",
  "relatorios",
  "ferramentas",
  "configuracoes",
  "escritorio",
  "equipe",
  "configuracoes-resumo",
  "plano",
  "conexoes",
  "conexoes-email",
  "conexoes-whatsapp",
  "conexoes-ia",
  "conexoes-quarentena",
  "conexoes-historico",
] as const;

export type IdDaTela = (typeof TELAS)[number];

export type PerguntaPronta = { pergunta: string; resposta: string };

export type EntradaDoManual = {
  tela: IdDaTela;
  /** O nome da tela como aparece no menu ou no título. */
  titulo: string;
  /** Uma ou duas frases: para que a tela serve. */
  paraQueServe: string;
  /** Passos curtos, na ordem em que a pessoa usa a tela. */
  comoUsar: string[];
  /** De 3 a 6 perguntas que alguém faria nesta tela, com a resposta pronta. */
  perguntas: PerguntaPronta[];
};

export type TermoDoGlossario = { termo: string; explicacao: string };

export type PassoDoTour = { titulo: string; texto: string; href: string | null };
