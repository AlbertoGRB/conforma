import { CATALOGO } from "../analise/catalogo.ts";
import type { Marcador, PedidoDeTexto, FatoParaIA, ValorMarcador } from "../redacao/index.ts";
import { nomeDoClienteEhDePessoa } from "../relatorio/regras.ts";
import type {
  CausaDoResumo,
  ContaDoResumo,
  EscopoDoResumo,
  FatosDoResumo,
  ItemDaLista,
  PapelDoResumo,
} from "./tipos.ts";

export type * from "./tipos.ts";
export { diaDeBrasilia, ehDiaUtil, feriadoNacional, pascoa } from "./calendario.ts";

/** O resumo sai por e-mail e WhatsApp: cliente cujo nome é de uma pessoa aparece só como "Cliente MEI". */
function nomeNoResumo(c: CausaDoResumo): string {
  return nomeDoClienteEhDePessoa({ razaoSocial: c.clienteNome, regime: c.clienteRegime })
    ? "Cliente MEI"
    : c.clienteNome;
}

/** Teste que acaba em poucos dias passa a entrar no resumo. */
export const DIAS_DE_AVISO_DO_TESTE = 7;
/** Cliente sem nota no mês só vira aviso depois do dia 10: antes disso ainda há prazo para o envio. */
export const DIA_DO_MES_DOS_SEM_NOTA = 10;
export const MAXIMO_DE_CAUSAS = 3;

/** Quem vê o quê. A regra do banco (`public.montar_resumo`) é a mesma. */
export function escopoDoResumo(papel: PapelDoResumo): EscopoDoResumo {
  const dono = papel === "dono";
  return { semResponsavel: dono, itensDeConta: dono };
}

const ORDEM_DA_GRAVIDADE = { bloqueia: 0, corrigir: 1, revisar: 2 } as const;

function mostraSemNota(f: FatosDoResumo): boolean {
  return f.clientesSemNota > 0 && Number(f.dia.slice(8, 10)) >= DIA_DO_MES_DOS_SEM_NOTA;
}

function contaPedeAtencao(c: ContaDoResumo | null): c is ContaDoResumo {
  if (!c) return false;
  if (c.lotesEmQuarentena > 0) return true;
  if (c.situacao === "atrasada") return true;
  return (
    c.situacao === "teste" && c.diasRestantes !== null && c.diasRestantes <= DIAS_DE_AVISO_DO_TESTE
  );
}

function novasPendencias(f: FatosDoResumo): number {
  const n = f.pendenciasNovas;
  return n.bloqueia + n.corrigir + n.revisar;
}

/** Sem nada novo para a pessoa, o resumo não sai e a IA nem é chamada. */
export function resumoVazio(f: FatosDoResumo): boolean {
  return (
    novasPendencias(f) === 0 &&
    f.causas.length === 0 &&
    f.notasFaltando === 0 &&
    !mostraSemNota(f) &&
    f.avisosQueFalharam === 0 &&
    !contaPedeAtencao(f.conta)
  );
}

function causasEmOrdem(f: FatosDoResumo) {
  return [...f.causas]
    .sort(
      (a, b) =>
        ORDEM_DA_GRAVIDADE[a.gravidade] - ORDEM_DA_GRAVIDADE[b.gravidade] ||
        b.notasAbertas - a.notasAbertas,
    )
    .slice(0, MAXIMO_DE_CAUSAS);
}

const notas = (n: number) => `${n} ${n === 1 ? "nota" : "notas"}`;
const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

/**
 * A lista que o sistema monta, igual na tela e na mensagem: tudo vem do banco, com o link da fila
 * certa. O dono vê o escritório inteiro; os outros, só o que é deles.
 */
export function listaDoResumo(f: FatosDoResumo, papel: PapelDoResumo = "analista"): ItemDaLista[] {
  const itens: ItemDaLista[] = [];
  const n = f.pendenciasNovas;
  if (novasPendencias(f) > 0) {
    const partes = [
      n.bloqueia > 0 ? `${n.bloqueia} ${n.bloqueia === 1 ? "bloqueia" : "bloqueiam"}` : null,
      n.corrigir > 0 ? `${n.corrigir} para corrigir` : null,
      n.revisar > 0 ? `${n.revisar} para revisar` : null,
    ].filter((p): p is string => p !== null);
    itens.push({
      rotulo: `Pendências novas: ${partes.join(", ")}`,
      href: papel === "dono" ? "/pendencias" : "/pendencias?responsavel=eu",
    });
  }
  for (const c of causasEmOrdem(f)) {
    itens.push({
      rotulo: `${nomeNoResumo(c)}: 1 ajuste resolve ${notas(c.notasAbertas)} (${CATALOGO[c.codigo].titulo})`,
      href: `/pendencias?clienteId=${c.clienteId}&codigo=${c.codigo}`,
    });
  }
  if (f.notasFaltando > 0) {
    itens.push({ rotulo: `Notas faltando: ${f.notasFaltando}`, href: "/pendencias?aba=faltando" });
  }
  if (mostraSemNota(f)) {
    itens.push({
      rotulo: `Clientes sem nota no mês: ${f.clientesSemNota}`,
      href: "/pendencias?aba=faltando",
    });
  }
  if (f.avisosQueFalharam > 0) {
    itens.push({
      rotulo: `Avisos ao cliente que falharam ontem: ${f.avisosQueFalharam}`,
      href: "/clientes",
    });
  }
  const conta = f.conta;
  if (contaPedeAtencao(conta)) {
    if (conta.lotesEmQuarentena > 0) {
      itens.push({
        rotulo: `Lotes na quarentena: ${conta.lotesEmQuarentena}`,
        href: "/configuracoes/conexoes/quarentena",
      });
    }
    if (conta.situacao === "teste" && conta.diasRestantes !== null) {
      itens.push({
        rotulo: `Teste grátis: ${conta.diasRestantes === 1 ? "falta" : "faltam"} ${dias(conta.diasRestantes)}`,
        href: "/configuracoes/plano",
      });
    }
    if (conta.situacao === "atrasada" && conta.diasRestantes !== null) {
      itens.push({
        rotulo: `Cobrança em atraso: a conta suspende em ${dias(conta.diasRestantes)}`,
        href: "/configuracoes/plano",
      });
    }
  }
  return itens;
}

/**
 * O pedido para a IA e os valores que só o sistema conhece. A IA vê títulos de catálogo e
 * marcadores; razão social, número e data entram depois, no `preencher`.
 */
export function fatosParaIA(f: FatosDoResumo): {
  pedido: PedidoDeTexto;
  valores: Record<Marcador, ValorMarcador>;
} {
  const valores: Record<Marcador, ValorMarcador> = {};
  const fatos: FatoParaIA[] = [];
  const contagem = (marcador: Marcador, valor: number): Marcador => {
    valores[marcador] = { tipo: "contagem", valor };
    return marcador;
  };
  const fato = (
    codigo: string,
    titulo: string,
    orientacao: string,
    marcadores: Marcador[],
  ): FatoParaIA => ({ codigo, titulo, orientacao, campos: [], marcadores, descricaoProduto: null });

  const n = f.pendenciasNovas;
  if (novasPendencias(f) > 0) {
    const marcadores: Marcador[] = [];
    const partes: string[] = [];
    if (n.bloqueia > 0) {
      partes.push(`que bloqueiam ${contagem("{novas_bloqueia}", n.bloqueia)}`);
      marcadores.push("{novas_bloqueia}");
    }
    if (n.corrigir > 0) {
      partes.push(`para corrigir ${contagem("{novas_corrigir}", n.corrigir)}`);
      marcadores.push("{novas_corrigir}");
    }
    if (n.revisar > 0) {
      partes.push(`para revisar ${contagem("{novas_revisar}", n.revisar)}`);
      marcadores.push("{novas_revisar}");
    }
    fatos.push(
      fato(
        "RESUMO_PENDENCIAS_NOVAS",
        "Pendências novas desde o último resumo",
        `Chegaram pendências ${partes.join(", ")}.`,
        marcadores,
      ),
    );
  }

  causasEmOrdem(f).forEach((c, indice) => {
    const i = indice + 1;
    valores[`{cliente_${i}}`] = { tipo: "nome", valor: nomeNoResumo(c) };
    contagem(`{notas_${i}}`, c.notasAbertas);
    fatos.push(
      fato(
        "RESUMO_CAUSA",
        "Um ajuste resolve várias notas",
        `Em {cliente_${i}}, o ajuste "${CATALOGO[c.codigo].titulo}" resolve {notas_${i}} notas.`,
        [`{cliente_${i}}`, `{notas_${i}}`],
      ),
    );
  });

  if (f.notasFaltando > 0) {
    contagem("{notas_faltando}", f.notasFaltando);
    fatos.push(
      fato(
        "RESUMO_NOTAS_FALTANDO",
        "Notas faltando na numeração",
        "Faltam {notas_faltando} intervalos de notas que ainda não chegaram.",
        ["{notas_faltando}"],
      ),
    );
  }
  if (mostraSemNota(f)) {
    contagem("{clientes_sem_nota}", f.clientesSemNota);
    fatos.push(
      fato(
        "RESUMO_CLIENTES_SEM_NOTA",
        "Clientes sem nota no mês",
        "Há {clientes_sem_nota} clientes que ainda não enviaram nota neste mês.",
        ["{clientes_sem_nota}"],
      ),
    );
  }
  if (f.avisosQueFalharam > 0) {
    contagem("{avisos_falharam}", f.avisosQueFalharam);
    fatos.push(
      fato(
        "RESUMO_AVISOS_FALHARAM",
        "Avisos ao cliente que falharam ontem",
        "Falharam {avisos_falharam} avisos ao cliente e vale tentar de novo.",
        ["{avisos_falharam}"],
      ),
    );
  }
  const conta = f.conta;
  if (contaPedeAtencao(conta)) {
    if (conta.lotesEmQuarentena > 0) {
      contagem("{lotes_quarentena}", conta.lotesEmQuarentena);
      fatos.push(
        fato(
          "RESUMO_QUARENTENA",
          "Lotes na quarentena",
          "Há {lotes_quarentena} lotes de arquivos esperando uma decisão.",
          ["{lotes_quarentena}"],
        ),
      );
    }
    if (conta.situacao === "teste" && conta.diasRestantes !== null) {
      contagem("{dias_do_teste}", conta.diasRestantes);
      fatos.push(
        fato(
          "RESUMO_TESTE",
          "Teste grátis chegando ao fim",
          "O teste grátis acaba em {dias_do_teste} dias.",
          ["{dias_do_teste}"],
        ),
      );
    }
    if (conta.situacao === "atrasada" && conta.diasRestantes !== null) {
      contagem("{dias_para_suspender}", conta.diasRestantes);
      fatos.push(
        fato(
          "RESUMO_COBRANCA",
          "Cobrança em atraso",
          "A conta será suspensa em {dias_para_suspender} dias se a cobrança não for paga.",
          ["{dias_para_suspender}"],
        ),
      );
    }
  }

  // O tom real vem da configuração do escritório; a 017 o troca ao redigir.
  return { pedido: { tipo: "resumo_manha", tom: "proximo", obrigatorios: [], fatos }, valores };
}

/** O texto da IA (ou da reserva), a lista com o endereço completo e, no e-mail, o descadastro. */
export function textoDoResumo(p: {
  textoDaIa: string;
  lista: ItemDaLista[];
  enderecoBase: string;
  linkDeDescadastro: string | null;
}): string {
  const base = p.enderecoBase.replace(/\/+$/, "");
  const partes = [p.textoDaIa.trim()];
  if (p.lista.length > 0) {
    partes.push(p.lista.map((i) => `- ${i.rotulo} ${base}${i.href}`).join("\n"));
  }
  if (p.linkDeDescadastro) {
    partes.push(`Não quero mais receber este e-mail: ${p.linkDeDescadastro}`);
  }
  return partes.join("\n\n");
}
