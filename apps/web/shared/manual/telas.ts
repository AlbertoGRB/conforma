import type { IdDaTela } from "./tipos";

const UUID = "[0-9a-f-]{36}";

/** Da mais específica para a mais geral: a primeira que casa decide. */
const ROTAS: [RegExp, IdDaTela][] = [
  [/^\/painel\/?$/, "painel"],
  [/^\/resumo\/?$/, "resumo"],
  [/^\/clientes\/novo\/?$/, "cliente-novo"],
  [new RegExp(`^/clientes/${UUID}/avisar/?$`), "aviso"],
  [new RegExp(`^/clientes/${UUID}/?$`), "cliente"],
  [/^\/clientes\/?$/, "clientes"],
  [new RegExp(`^/notas/${UUID}/?$`), "nota"],
  [/^\/pendencias\/?$/, "pendencias"],
  [/^\/importar\/?$/, "importar"],
  [/^\/relatorios\/?$/, "relatorios"],
  [/^\/caixa-de-ferramentas\/?$/, "ferramentas"],
  [/^\/configuracoes\/escritorio\/?$/, "escritorio"],
  [/^\/configuracoes\/equipe\/?$/, "equipe"],
  [/^\/configuracoes\/resumo\/?$/, "configuracoes-resumo"],
  [/^\/configuracoes\/plano\/?$/, "plano"],
  [/^\/configuracoes\/conexoes\/email\/?$/, "conexoes-email"],
  [/^\/configuracoes\/conexoes\/whatsapp\/?$/, "conexoes-whatsapp"],
  [/^\/configuracoes\/conexoes\/ia\/?$/, "conexoes-ia"],
  [/^\/configuracoes\/conexoes\/quarentena\/?$/, "conexoes-quarentena"],
  [/^\/configuracoes\/conexoes\/historico\/?$/, "conexoes-historico"],
  [/^\/configuracoes\/conexoes\/?$/, "conexoes"],
  [/^\/configuracoes\/?$/, "configuracoes"],
];

/** A tela da área logada pelo caminho do navegador; null fora dela. */
export function telaDoCaminho(caminho: string): IdDaTela | null {
  return ROTAS.find(([rota]) => rota.test(caminho))?.[1] ?? null;
}

/** O id do recurso da tela (cliente ou nota), quando ela mostra um. */
export function recursoDoCaminho(caminho: string): string | null {
  const achado = new RegExp(`^/(?:clientes|notas)/(${UUID})(?:/|$)`).exec(caminho);
  return achado?.[1] ?? null;
}
