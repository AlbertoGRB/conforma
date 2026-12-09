import type {
  ConferirEntrada,
  ConferirSaida,
  Marcador,
  PedidoDeTexto,
  Preencher,
  TextoDeReserva,
  TipoTexto,
  Tom,
  ValorMarcador,
} from "./tipos.ts";

export type * from "./tipos.ts";

/** Minúsculas, sem acento e com espaço único: a base de toda comparação de texto desta pasta. */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const FORMATO_DO_MARCADOR = /^\{[a-z][a-z0-9_]*\}$/;

const TAMANHO_MAXIMO_DA_DESCRICAO = 300;
const EMAIL = /[^\s@"]+@[^\s@"]+\.[a-z]{2,}/i;
// Sequência de dígitos com os separadores que se usa em CPF, CNPJ e telefone.
const SEQUENCIA_DE_DIGITOS = /\+?\(?\d[\d\s().\-/]{7,}\d/g;
const CNPJ_ALFANUMERICO = /\b(?=[0-9A-Z]{0,11}\d)(?=[0-9A-Z]{0,11}[A-Z])[0-9A-Z]{12}\d{2}\b/;

function motivoDosDigitos(texto: string): string | null {
  for (const sequencia of texto.match(SEQUENCIA_DE_DIGITOS) ?? []) {
    const digitos = sequencia.replace(/\D/g, "");
    if (digitos.length === 14) return "cnpj";
    if (digitos.length === 11 && /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(sequencia.trim())) {
      return "cpf";
    }
    if (digitos.length >= 10 && digitos.length <= 13) return "cpf_ou_telefone";
  }
  return null;
}

function contemNome(textoNormalizado: string, nome: string): boolean {
  const alvo = normalizar(nome);
  if (alvo.length < 3) return false;
  const escapado = alvo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![a-z0-9])${escapado}(?![a-z0-9])`).test(textoNormalizado);
}

/**
 * A guarda de entrada: varre o pedido já serializado, que é o que iria para a IA, e recusa
 * dado pessoal. O motivo diz só a categoria; nunca o trecho achado.
 */
export const conferirEntrada: ConferirEntrada = (pedido, proibidos) => {
  for (const marcador of [...pedido.obrigatorios, ...pedido.fatos.flatMap((f) => f.marcadores)]) {
    if (!FORMATO_DO_MARCADOR.test(marcador)) return { ok: false, motivo: "marcador_malformado" };
  }
  for (const fato of pedido.fatos) {
    if ((fato.descricaoProduto?.length ?? 0) > TAMANHO_MAXIMO_DA_DESCRICAO) {
      return { ok: false, motivo: "descricao_longa" };
    }
  }

  const corpo = JSON.stringify(pedido);
  if (EMAIL.test(corpo)) return { ok: false, motivo: "email" };
  const dosDigitos = motivoDosDigitos(corpo);
  if (dosDigitos) return { ok: false, motivo: dosDigitos };
  if (CNPJ_ALFANUMERICO.test(corpo)) return { ok: false, motivo: "cnpj" };

  const normalizado = normalizar(corpo);
  if (proibidos.some((nome) => contemNome(normalizado, nome))) {
    return { ok: false, motivo: "nome_conhecido" };
  }
  return { ok: true };
};

const TAMANHO_MAXIMO_DO_TEXTO = 1200;
const MARCADOR = /\{[^{}\s]*\}/g;

// "um" e "uma" ficam de fora: são artigos. Ordinais ("primeiro") também passam.
const NUMEROS_POR_EXTENSO = [
  ...["zero", "dois", "duas", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"],
  ...["onze", "doze", "treze", "quatorze", "catorze", "quinze", "dezesseis", "dezessete"],
  ...["dezoito", "dezenove", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta"],
  ...["oitenta", "noventa", "cem", "cento", "duzentos", "duzentas", "trezentos", "trezentas"],
  ...["quatrocentos", "quatrocentas", "quinhentos", "quinhentas", "seiscentos", "seiscentas"],
  ...["setecentos", "setecentas", "oitocentos", "oitocentas", "novecentos", "novecentas"],
  ...["mil", "milhao", "milhoes", "bilhao", "bilhoes", "reais", "centavo", "centavos"],
];
const POR_EXTENSO = new RegExp(`\\b(?:${NUMEROS_POR_EXTENSO.join("|")})\\b`);

/**
 * A guarda de saída: o texto da IA não pode trazer número, valor, endereço nem marcador que
 * o pedido não tinha, e precisa trazer os obrigatórios.
 */
export const conferirSaida: ConferirSaida = (texto, permitidos, obrigatorios) => {
  if (texto.trim().length === 0) return { ok: false, motivo: "texto_vazio" };
  if (texto.length > TAMANHO_MAXIMO_DO_TEXTO) return { ok: false, motivo: "texto_longo" };

  const aceitos = new Set<string>([...permitidos, ...obrigatorios]);
  const encontrados: string[] = texto.match(MARCADOR) ?? [];
  if (encontrados.some((m) => !aceitos.has(m))) {
    return { ok: false, motivo: "marcador_desconhecido" };
  }

  const semMarcadores = texto.replace(MARCADOR, " ");
  if (/[{}]/.test(semMarcadores)) return { ok: false, motivo: "marcador_malformado" };
  if (obrigatorios.some((m) => !encontrados.includes(m))) {
    return { ok: false, motivo: "marcador_ausente" };
  }
  if (/\d/.test(semMarcadores)) return { ok: false, motivo: "digito" };
  if (POR_EXTENSO.test(normalizar(semMarcadores))) {
    return { ok: false, motivo: "numero_por_extenso" };
  }
  if (/@|https?:|www\./i.test(semMarcadores)) return { ok: false, motivo: "link_ou_email" };
  return { ok: true };
};

/** Decimal em string para "1.234,56", sem passar por float; arredonda meio para cima no centavo. */
function formatarDinheiro(decimal: string): string {
  const partes = /^(-?)(\d+)(?:\.(\d+))?$/.exec(decimal.trim());
  if (!partes) throw new Error("valor de dinheiro inválido");
  const [, sinal = "", inteiro = "0", fracao = ""] = partes;
  let centavos = BigInt(inteiro) * 100n + BigInt((fracao + "00").slice(0, 2));
  if (fracao.length > 2 && fracao.charCodeAt(2) >= 53) centavos += 1n;
  const reais = (centavos / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const resto = (centavos % 100n).toString().padStart(2, "0");
  return `${sinal && centavos !== 0n ? "-" : ""}R$ ${reais},${resto}`;
}

function formatarData(iso: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!partes) throw new Error("data inválida");
  return `${partes[3]}/${partes[2]}/${partes[1]}`;
}

function formatar(valor: ValorMarcador): string {
  switch (valor.tipo) {
    case "dinheiro":
      return formatarDinheiro(valor.valor);
    case "data":
      return formatarData(valor.valor);
    case "contagem":
      return valor.valor.toLocaleString("pt-BR");
    case "nome":
    case "codigo":
      return valor.valor;
  }
}

/** Troca cada marcador pelo valor real, numa passada só: um nome que traga "{x}" não é expandido. */
export const preencher: Preencher = (texto, valores) =>
  texto.replace(MARCADOR, (marcador) => {
    const valor = valores[marcador as Marcador] as ValorMarcador | undefined;
    if (!valor) throw new Error(`sem valor para o marcador ${marcador}`);
    return formatar(valor);
  });

type Modelo = {
  abertura: (comCliente: boolean) => string;
  semFatos: string;
  comFatos: string;
  fecho: (comEscritorio: boolean) => string;
};

const PEDIDO_FORMAL =
  "Para fechar a conferência do período, precisamos que nos envie as notas fiscais emitidas e recebidas, em arquivo XML. Agradecemos a colaboração.";
const PEDIDO_PROXIMO =
  "Para fechar a conferência, pode mandar para a gente as notas emitidas e recebidas, em XML? Obrigado!";

const RECADO_FORMAL =
  "Segue o relatório de conformidade das suas notas fiscais de {mes}. Ele mostra o que conferimos e o que ainda precisa de ajuste, com a orientação para cada ponto.";
const RECADO_PROXIMO =
  "Mandamos aqui o relatório das suas notas de {mes}: o que a gente conferiu e o que ainda precisa de ajuste, com o jeito de resolver cada ponto.";

const MODELOS: Record<TipoTexto, Record<Tom, Modelo>> = {
  aviso_cliente: {
    formal: {
      abertura: (c) => (c ? "Prezado(a) {cliente}," : "Prezado(a),"),
      semFatos:
        "Identificamos pontos nas suas notas fiscais que precisam de atenção. Em breve entraremos em contato com os detalhes.",
      comFatos:
        "Na conferência das suas notas fiscais, identificamos os pontos a seguir, que precisam de ajuste:",
      fecho: (e) => (e ? "Atenciosamente,\n{escritorio}" : "Atenciosamente,"),
    },
    proximo: {
      abertura: (c) => (c ? "Olá, {cliente}!" : "Olá!"),
      semFatos:
        "Vimos alguns pontos nas suas notas que precisam de atenção. Já já a gente manda os detalhes.",
      comFatos: "Conferindo as suas notas, vimos estes pontos que precisam de ajuste:",
      fecho: (e) => (e ? "Um abraço,\n{escritorio}" : "Um abraço,"),
    },
  },
  resumo_manha: {
    formal: {
      abertura: () => "Bom dia.",
      semFatos: "Não há pendências novas para destacar no resumo de hoje.",
      comFatos: "Segue o resumo da conferência de hoje:",
      fecho: () => "Bom trabalho.",
    },
    proximo: {
      abertura: () => "Bom dia, equipe!",
      semFatos: "Hoje não tem pendência nova para destacar.",
      comFatos: "Este é o resumo de hoje:",
      fecho: () => "Bom trabalho!",
    },
  },
  pedido_notas: {
    formal: {
      abertura: (c) => (c ? "Prezado(a) {cliente}," : "Prezado(a),"),
      semFatos: PEDIDO_FORMAL,
      comFatos: PEDIDO_FORMAL,
      fecho: (e) => (e ? "Atenciosamente,\n{escritorio}" : "Atenciosamente,"),
    },
    proximo: {
      abertura: (c) => (c ? "Olá, {cliente}!" : "Olá!"),
      semFatos: PEDIDO_PROXIMO,
      comFatos: PEDIDO_PROXIMO,
      fecho: (e) => (e ? "Um abraço,\n{escritorio}" : "Um abraço,"),
    },
  },
  recado_relatorio: {
    formal: {
      abertura: (c) => (c ? "Prezado(a) {cliente}," : "Prezado(a),"),
      semFatos: RECADO_FORMAL,
      comFatos: RECADO_FORMAL,
      fecho: (e) => (e ? "Atenciosamente,\n{escritorio}" : "Atenciosamente,"),
    },
    proximo: {
      abertura: (c) => (c ? "Olá, {cliente}!" : "Olá!"),
      semFatos: RECADO_PROXIMO,
      comFatos: RECADO_PROXIMO,
      fecho: (e) => (e ? "Um abraço,\n{escritorio}" : "Um abraço,"),
    },
  },
};

const exige = (pedido: PedidoDeTexto, marcador: Marcador) => pedido.obrigatorios.includes(marcador);

/**
 * O texto fixo de quando a IA falha, estoura o teto ou a guarda recusa. Os marcadores que o
 * pedido exige entram sempre; o resto vem dos fatos, que são texto do catálogo, nunca dado pessoal.
 */
export const textoDeReserva: TextoDeReserva = (pedido) => {
  const modelo = MODELOS[pedido.tipo][pedido.tom];
  const itens =
    pedido.tipo === "pedido_notas" || pedido.tipo === "recado_relatorio"
      ? []
      : pedido.fatos.map((f) => `- ${f.titulo}: ${f.orientacao}`);

  const miolo = itens.length > 0 ? `${modelo.comFatos}\n${itens.join("\n")}` : modelo.semFatos;
  let texto = [
    modelo.abertura(exige(pedido, "{cliente}")),
    miolo,
    modelo.fecho(exige(pedido, "{escritorio}")),
  ].join("\n\n");

  const faltam = pedido.obrigatorios.filter((m) => !texto.includes(m));
  if (faltam.length > 0) texto += `\n\nReferência: ${faltam.join(" ")}`;
  return texto;
};
