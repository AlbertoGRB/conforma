/**
 * Domínio do aviso ao cliente (spec 006). Puro: sem banco, sem relógio, sem env. Monta o pedido da
 * IA redatora (017) só com marcadores e catálogo, e confere o texto final antes de sair.
 */
import type { CodigoDePendencia } from "../analise/index.ts";
import type { Marcador, PedidoDeTexto, ValorMarcador } from "../redacao/index.ts";
import { TEXTOS_AO_CLIENTE } from "./textos.ts";

export { TEXTOS_AO_CLIENTE };

export const TETO_DE_ITENS_DO_AVISO = 5;
export const TETO_DE_NOTAS_CITADAS = 8;
/** O mesmo da guarda de entrada da 017. */
export const TAMANHO_MAXIMO_DA_DESCRICAO = 300;
export const TAMANHO_MAXIMO_DO_TEXTO_DO_AVISO = 3000;
const TAMANHO_MAXIMO_DO_ASSUNTO = 150;

export type ItemParaOPedido = {
  codigo: CodigoDePendencia;
  campos: string[];
  /** "NF-e 18.204", em ordem; o total pode passar de 8. */
  notas: { rotulo: string }[];
  /** Total real de notas quando `notas` traz só as primeiras; sem ele vale `notas.length`. */
  notasTotal?: number;
  /** Decimal em reais; null = não mensurado. */
  valorEmJogo: string | null;
  ncm: string | null;
  nbs: string | null;
  /** Só NF-e e NFC-e; ainda sem limpeza. */
  descricao: string | null;
};

/** "NF-e 18.204 e NF-e 18.211"; acima do limite, "NF-e 1, ... e mais N". */
export function formatarListaDeNotas(
  rotulos: string[],
  limite: number,
  total: number = rotulos.length,
): string {
  if (rotulos.length === 0) return "";
  if (total > limite) {
    return `${rotulos.slice(0, limite).join(", ")} e mais ${total - limite}`;
  }
  if (rotulos.length === 1) return rotulos[0]!;
  return `${rotulos.slice(0, -1).join(", ")} e ${rotulos[rotulos.length - 1]!}`;
}

const EMAIL = /[^\s@"]+@[^\s@"]+\.[a-z]{2,}/gi;
// Corrida de dígitos com os separadores de CPF, CNPJ, EAN e telefone.
const CORRIDA_COM_SEPARADOR = /\+?\(?\d[\d\s().\-/]{6,}\d/g;

/** Tira sequência de 8 ou mais dígitos, e-mail e excesso, e corta em 300 caracteres. */
export function limparDescricao(texto: string | null): string | null {
  if (texto === null) return null;
  const limpo = texto
    .replace(EMAIL, " ")
    .replace(CORRIDA_COM_SEPARADOR, (trecho) =>
      trecho.replace(/\D/g, "").length >= 8 ? " " : trecho,
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TAMANHO_MAXIMO_DA_DESCRICAO)
    .trimEnd();
  return limpo === "" ? null : limpo;
}

export function montarPedidoDoAviso(p: {
  cliente: string;
  contato: string;
  escritorio: string;
  itens: ItemParaOPedido[];
}): { pedido: PedidoDeTexto; valores: Record<Marcador, ValorMarcador> } {
  const valores: Record<Marcador, ValorMarcador> = {
    "{cliente}": { tipo: "nome", valor: p.cliente },
    "{escritorio}": { tipo: "nome", valor: p.escritorio },
    "{contato}": { tipo: "nome", valor: p.contato },
  };
  const obrigatorios: Marcador[] = ["{cliente}", "{escritorio}"];

  const fatos = p.itens.map((item, indice) => {
    const i = indice + 1;
    const marcadores: Marcador[] = [`{notas_${i}}`, `{qtd_${i}}`];
    obrigatorios.push(`{notas_${i}}`);
    valores[`{notas_${i}}`] = {
      tipo: "codigo",
      valor: formatarListaDeNotas(
        item.notas.map((n) => n.rotulo),
        TETO_DE_NOTAS_CITADAS,
        item.notasTotal ?? item.notas.length,
      ),
    };
    valores[`{qtd_${i}}`] = { tipo: "contagem", valor: item.notasTotal ?? item.notas.length };
    if (item.valorEmJogo !== null) {
      marcadores.push(`{valor_${i}}`);
      valores[`{valor_${i}}`] = { tipo: "dinheiro", valor: item.valorEmJogo };
    }
    if (item.ncm) {
      marcadores.push(`{ncm_${i}}`);
      valores[`{ncm_${i}}`] = { tipo: "codigo", valor: item.ncm };
    }
    if (item.nbs) {
      marcadores.push(`{nbs_${i}}`);
      valores[`{nbs_${i}}`] = { tipo: "codigo", valor: item.nbs };
    }
    if (indice === 0) marcadores.push("{contato}");
    const texto = TEXTOS_AO_CLIENTE[item.codigo];
    return {
      codigo: item.codigo,
      titulo: `${texto.titulo} (notas {notas_${i}})`,
      orientacao: texto.orientacao,
      campos: item.campos,
      marcadores,
      descricaoProduto: limparDescricao(item.descricao),
    };
  });

  // O tom real vem da configuração do escritório; a 017 o troca ao redigir.
  const pedido: PedidoDeTexto = { tipo: "aviso_cliente", tom: "formal", obrigatorios, fatos };
  return { pedido, valores };
}

function cpfValido(digitos: string): boolean {
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false;
  for (const tamanho of [9, 10]) {
    let soma = 0;
    for (let k = 0; k < tamanho; k++) soma += Number(digitos[k]) * (tamanho + 1 - k);
    const digito = ((soma * 10) % 11) % 10;
    if (digito !== Number(digitos[tamanho])) return false;
  }
  return true;
}

const CORRIDA_DE_DIGITOS = /\d(?:[ .\-/]?\d)*/g;
const CPF_FORMATADO = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/;
const CNPJ_ALFANUMERICO = /\b(?=[0-9A-Z]{0,11}\d)(?=[0-9A-Z]{0,11}[A-Z])[0-9A-Z]{12}\d{2}\b/;

/** Recusa o que não pode sair no aviso: CPF, CNPJ, chave de acesso e sequência longa de dígitos. */
export function conferirTextoDoAviso(texto: string):
  | { ok: true }
  | {
      ok: false;
      motivo: "vazio" | "longo" | "cpf" | "cnpj" | "chave_de_acesso" | "sequencia_longa";
    } {
  if (texto.trim() === "") return { ok: false, motivo: "vazio" };
  if (texto.length > TAMANHO_MAXIMO_DO_TEXTO_DO_AVISO) return { ok: false, motivo: "longo" };
  for (const corrida of texto.match(CORRIDA_DE_DIGITOS) ?? []) {
    const digitos = corrida.replace(/\D/g, "");
    if (digitos.length === 44 || digitos.length === 50) {
      return { ok: false, motivo: "chave_de_acesso" };
    }
    if (digitos.length === 14) return { ok: false, motivo: "cnpj" };
    if (digitos.length === 11 && (CPF_FORMATADO.test(corrida) || cpfValido(digitos))) {
      return { ok: false, motivo: "cpf" };
    }
    if (digitos.length >= 15) return { ok: false, motivo: "sequencia_longa" };
  }
  if (CNPJ_ALFANUMERICO.test(texto)) return { ok: false, motivo: "cnpj" };
  return { ok: true };
}

export function assuntoDoAviso(escritorio: string): string {
  return `Conferência das suas notas fiscais · ${escritorio}`.slice(0, TAMANHO_MAXIMO_DO_ASSUNTO);
}

export function rodapeDoAviso(canalDeAtendimento: string | null): string | null {
  const canal = canalDeAtendimento?.trim();
  return canal ? `Em caso de dúvida, fale com a gente: ${canal}` : null;
}
