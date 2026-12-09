import type { Marcador, ResultadoDaGuarda, ValorMarcador } from "../redacao/index.ts";

/**
 * O assistente da spec 019 explica a tela com o que ela mostra. Antes de ir para a IA, o texto
 * da tela é reduzido: nome conhecido e número viram marcador (o preenchimento devolve o valor
 * depois), e CPF, CNPJ, chave de acesso, telefone e e-mail saem de vez.
 */

/** O que vai para a IA: o manual (texto nosso) e a tela e a pergunta já reduzidas. */
export type PedidoDeExplicacao = {
  tela: string;
  manual: string;
  fatos: string[];
  pergunta: string;
};

export interface ExplicadorIA {
  explicar(p: PedidoDeExplicacao): Promise<{
    texto: string;
    tokens: { entrada: number; saida: number };
    modelo: string;
  }>;
}

const REMOVIDO = "[dado removido]";
const EMAIL = /[^\s@"()]+@[^\s@"()]+\.[a-z]{2,}/gi;
// Sequência de dígitos com os separadores de CPF, CNPJ, telefone e chave de acesso.
const SEQUENCIA_DE_DIGITOS = /\+?\(?\d[\d\s().\-/]{7,}\d/g;
const CNPJ_ALFANUMERICO = /\b(?=[0-9A-Z]{0,11}\d)(?=[0-9A-Z]{0,11}[A-Z])[0-9A-Z]{12}\d{2}\b/g;
const NUMERO = /\d+(?:[.,]\d+)*/g;
const MARCADOR = /\{[^{}\s]*\}/g;
const MARCADOR_OU_NUMERO = /\{[a-z]+_\d+\}|\d+(?:[.,]\d+)*/g;
const DIGITOS_DE_DADO_PESSOAL = 10;
const TAMANHO_MAXIMO_DA_RESPOSTA = 2000;

const VARIANTES: Record<string, string> = {
  a: "[aáàâãä]",
  e: "[eéèêë]",
  i: "[iíìîï]",
  o: "[oóòôõö]",
  u: "[uúùûü]",
  c: "[cç]",
  n: "[nñ]",
};

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** O nome casa com ou sem acento, em qualquer caixa, e só como palavra inteira. */
function padraoDoNome(nome: string): RegExp | null {
  const base = semAcento(nome).replace(/\s+/g, " ").trim();
  if (base.length < 3) return null;
  const corpo = [...base]
    .map((c) => (c === " " ? "\\s+" : (VARIANTES[c] ?? c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))))
    .join("");
  return new RegExp(`(?<![\\p{L}\\p{N}])${corpo}(?![\\p{L}\\p{N}])`, "giu");
}

function semDadoPessoal(texto: string): { texto: string; removidos: number } {
  let removidos = 0;
  const remover = () => {
    removidos++;
    return REMOVIDO;
  };
  const limpo = texto
    .replace(EMAIL, remover)
    .replace(CNPJ_ALFANUMERICO, remover)
    .replace(SEQUENCIA_DE_DIGITOS, (trecho) =>
      trecho.replace(/\D/g, "").length >= DIGITOS_DE_DADO_PESSOAL ? remover() : trecho,
    );
  return { texto: limpo, removidos };
}

export type TextosReduzidos = {
  textos: string[];
  /** Fica no servidor: só os marcadores vão para a IA. */
  valores: Record<Marcador, ValorMarcador>;
  removidos: number;
};

export function reduzirParaIA(textos: string[], nomesConhecidos: string[]): TextosReduzidos {
  const valores: Record<Marcador, ValorMarcador> = {};
  const marcadorDoNome = new Map<string, Marcador>();
  const marcadorDoNumero = new Map<string, Marcador>();
  let removidos = 0;

  const nomes = [...new Set(nomesConhecidos)]
    .sort((a, b) => b.length - a.length)
    .flatMap((nome) => {
      const padrao = padraoDoNome(nome);
      return padrao ? [{ nome, chave: semAcento(nome).replace(/\s+/g, " ").trim(), padrao }] : [];
    });

  const reduzidos = textos.map((original) => {
    // Chave e colchete do dado nunca viram marcador nem "[dado removido]" falsos.
    const semSimbolos = original.replace(/[{[]/g, "(").replace(/[}\]]/g, ")");
    const limpo = semDadoPessoal(semSimbolos);
    removidos += limpo.removidos;

    let texto = limpo.texto;
    for (const { nome, chave, padrao } of nomes) {
      texto = texto.replace(padrao, () => {
        let marcador = marcadorDoNome.get(chave);
        if (!marcador) {
          marcador = `{nome_${marcadorDoNome.size + 1}}`;
          marcadorDoNome.set(chave, marcador);
          valores[marcador] = { tipo: "nome", valor: nome };
        }
        return marcador;
      });
    }

    return texto.replace(MARCADOR_OU_NUMERO, (trecho) => {
      if (trecho.startsWith("{")) return trecho;
      let marcador = marcadorDoNumero.get(trecho);
      if (!marcador) {
        marcador = `{numero_${marcadorDoNumero.size + 1}}`;
        marcadorDoNumero.set(trecho, marcador);
        valores[marcador] = { tipo: "codigo", valor: trecho };
      }
      return marcador;
    });
  });

  return { textos: reduzidos, valores, removidos };
}

/**
 * A guarda da resposta: só marcador que foi no pedido, nenhum nome conhecido escrito por
 * extenso, nenhum dado pessoal e nenhum número que não esteja no texto confiável (o manual e a
 * pergunta). Assim a IA não inventa valor, prazo nem contagem.
 */
export function conferirExplicacao(
  texto: string,
  permitidos: Marcador[],
  confiavel: string,
  nomesConhecidos: string[],
): ResultadoDaGuarda {
  if (texto.trim().length === 0) return { ok: false, motivo: "texto_vazio" };
  if (texto.length > TAMANHO_MAXIMO_DA_RESPOSTA) return { ok: false, motivo: "texto_longo" };

  const aceitos = new Set<string>(permitidos);
  if ((texto.match(MARCADOR) ?? []).some((m) => !aceitos.has(m))) {
    return { ok: false, motivo: "marcador_desconhecido" };
  }
  const semMarcadores = texto.replace(MARCADOR, " ");
  if (/[{}]/.test(semMarcadores)) return { ok: false, motivo: "marcador_malformado" };
  if (/@|https?:|www\./i.test(semMarcadores)) return { ok: false, motivo: "link_ou_email" };
  if (semDadoPessoal(semMarcadores).removidos > 0) return { ok: false, motivo: "dado_pessoal" };
  for (const nome of nomesConhecidos) {
    const padrao = padraoDoNome(nome);
    if (padrao?.test(semMarcadores)) return { ok: false, motivo: "nome_conhecido" };
  }

  const numerosConfiaveis = new Set(confiavel.match(NUMERO) ?? []);
  if ((semMarcadores.match(NUMERO) ?? []).some((n) => !numerosConfiaveis.has(n))) {
    return { ok: false, motivo: "numero_desconhecido" };
  }
  return { ok: true };
}

const PALAVRAS_VAZIAS = new Set(
  [
    ...["o", "a", "os", "as", "um", "uma", "de", "do", "da", "dos", "das", "e", "em", "no", "na"],
    ...["nos", "nas", "ao", "aos", "que", "para", "pra", "pro", "por", "com", "eu", "me", "meu"],
    ...["minha", "se", "como", "qual", "quais", "quando", "onde", "isso", "esse", "essa", "este"],
    ...[
      "esta",
      "aqui",
      "tem",
      "ter",
      "ser",
      "sao",
      "e",
      "voce",
      "vc",
      "quer",
      "dizer",
      "significa",
    ],
  ].map(semAcento),
);

function palavras(texto: string): Set<string> {
  return new Set(
    semAcento(texto)
      .split(/[^a-z0-9]+/)
      .filter((p) => p.length > 1 && !PALAVRAS_VAZIAS.has(p))
      .map((p) => (p.length > 3 && p.endsWith("s") ? p.slice(0, -1) : p)),
  );
}

/** Sem a IA, a resposta pronta mais parecida com a pergunta; null quando nada se parece. */
export function melhorResposta<T extends { pergunta: string; resposta: string }>(
  pergunta: string,
  prontas: T[],
): T | null {
  const buscadas = palavras(pergunta);
  let melhor: { pronta: T; pontos: number } | null = null;
  for (const pronta of prontas) {
    const candidatas = palavras(pronta.pergunta);
    let comuns = 0;
    for (const p of candidatas) if (buscadas.has(p)) comuns++;
    if (comuns === 0) continue;
    const pontos = comuns + comuns / candidatas.size;
    if (!melhor || pontos > melhor.pontos) melhor = { pronta, pontos };
  }
  return melhor?.pronta ?? null;
}
