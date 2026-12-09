/** `compor`: o texto, os cartões e os blocos do relatório. A tela e o PDF só desenham o que sai daqui. */
import type { Severidade } from "../analise/index.ts";
import {
  decimalPositivo,
  formatarCnpj,
  formatarCompetencia,
  formatarConformidade,
  formatarData,
  formatarDataEHora,
  formatarDinheiro,
  nomeDoMes,
} from "./formatar.ts";
import { textoDaCausa } from "./regras.ts";
import type { DadosDoRelatorio } from "./tipos.ts";

export type Composicao = {
  cabecalho: {
    escritorio: string;
    iniciais: string;
    corHex: string;
    comLogo: boolean;
    competencia: string;
    titulo: string;
    cliente: string;
    cnpj: string;
  };
  faixa: string | null;
  placar: { percentual: string; frase: string; comparacao: string | null } | null;
  cartoes: { rotulo: string; valor: string }[];
  foraDaConferencia: string[];
  valorEmJogo: {
    principal: string;
    explicacao: string;
    projecao2027: string | null;
    notaSimulada: string | null;
    conferido: string | null;
  } | null;
  pendencias: {
    vazio: string | null;
    itens: {
      quantidade: string;
      titulo: string;
      comoCorrigir: string;
      severidade: string;
      valor: string | null;
      simulado: boolean;
    }[];
    restantes: string | null;
  } | null;
  faltando: { itens: string[]; restantes: string | null } | null;
  recado: { texto: string; assinatura: string } | null;
  anexo: {
    linhas: {
      modelo: string;
      numero: string;
      serie: string;
      emitidaEm: string;
      situacao: string;
      severidade: string;
    }[];
    restantes: string | null;
  } | null;
  avisos: string[];
  rodape: string[];
};

const SEVERIDADE_DONO: Record<Severidade, string> = {
  bloqueia: "Risco de recusa da nota",
  corrigir: "Precisa de correção",
  revisar: "Vale revisar",
};
const MODELO: Record<string, string> = { nfe: "NF-e", nfce: "NFC-e", nfse: "NFS-e" };

function plural(n: number, um: string, varios: string): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
}

function milhar(n: string): string {
  return /^\d+$/.test(n) ? n.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : n;
}

export function iniciaisDoEscritorio(nome: string): string {
  const letras = nome
    .split(/\s+/)
    .filter((p) => p.length > 2)
    .map((p) => p[0]!)
    .join("");
  return (letras.slice(0, 2) || nome.slice(0, 1) || "?").toUpperCase();
}

function descreverFalta(f: DadosDoRelatorio["faltando"][number]): string {
  if (f.tipo === "cliente_sem_nota") {
    return f.competencia
      ? `Sem nota emitida em ${formatarCompetencia(f.competencia)}`
      : "Sem nota emitida na competência";
  }
  const modelo = f.modelo ? MODELO[f.modelo] : "nota";
  const serie = f.serie ? `, série ${f.serie}` : "";
  const faixa = f.numeroDe && f.numeroAte && f.numeroDe !== f.numeroAte;
  const numero = faixa
    ? `Faltam as notas de número ${milhar(f.numeroDe!)} a ${milhar(f.numeroAte!)}`
    : `Falta a nota de número ${milhar(f.numeroDe ?? "")}`;
  return `${numero} (${modelo}${serie})`;
}

export function compor(d: DadosDoRelatorio): Composicao {
  const temPendencia = d.placar.abertas > 0;
  const cliente =
    d.cliente.nomeOcultado || !d.cliente.nome
      ? `Cliente CNPJ ${formatarCnpj(d.cliente.cnpj)}`
      : d.cliente.nome;
  const tem = (s: DadosDoRelatorio["secoes"][number]) => d.secoes.includes(s);
  const n = (v: number) => v.toLocaleString("pt-BR");

  const foraDaConferencia: string[] = [];
  if (d.placar.naoApuradas > 0) {
    const um = d.placar.naoApuradas === 1;
    foraDaConferencia.push(
      `${plural(d.placar.naoApuradas, "nota ainda não pôde", "notas ainda não puderam")} ser conferida${um ? "" : "s"} automaticamente`,
    );
  }
  if (d.placar.foraDaReforma > 0) {
    foraDaConferencia.push(
      `${plural(d.placar.foraDaReforma, "nota de antes da reforma ficou", "notas de antes da reforma ficaram")} de fora`,
    );
  }
  if (d.placar.simuladas > 0) {
    foraDaConferencia.push(
      `${plural(d.placar.simuladas, "nota de 2027 foi conferida", "notas de 2027 foram conferidas")} com alíquota simulada`,
    );
  }

  return {
    cabecalho: {
      escritorio: d.escritorio.nome,
      iniciais: iniciaisDoEscritorio(d.escritorio.nome),
      corHex: d.escritorio.corHex,
      comLogo: d.escritorio.logoCaminho !== null,
      competencia: formatarCompetencia(d.competencia),
      titulo: "Relatório de conformidade",
      cliente,
      cnpj: formatarCnpj(d.cliente.cnpj),
    },
    faixa: d.avisos.includes("competencia_em_andamento")
      ? `Competência em andamento: números até ${formatarData(d.retratoEm)}`
      : null,
    placar: tem("resumo")
      ? {
          percentual: formatarConformidade(d.placar.conformidadeBp, temPendencia),
          frase: `de conformidade nas notas conferidas em ${formatarCompetencia(d.competencia)}`,
          comparacao: d.anterior
            ? `Em ${nomeDoMes(d.anterior.competencia)} era ${formatarConformidade(d.anterior.conformidadeBp)}`
            : null,
        }
      : null,
    cartoes: tem("resumo")
      ? [
          { rotulo: "Notas conferidas", valor: n(d.placar.notasConferidas) },
          { rotulo: "Notas com risco de recusa apontadas", valor: n(d.placar.bloqueiamApontadas) },
          { rotulo: "Correções feitas", valor: n(d.placar.corrigidas) },
          { rotulo: "Notas ainda com pendência", valor: n(d.placar.abertas) },
        ]
      : [],
    foraDaConferencia: tem("resumo") ? foraDaConferencia : [],
    valorEmJogo:
      tem("valor_em_jogo") && decimalPositivo(d.placar.valorEmJogo)
        ? {
            principal: `${formatarDinheiro(d.placar.valorEmJogo)} em diferença de imposto apontada e ainda aberta`,
            explicacao:
              "Só o que dá para medir em reais; erros de classificação e de arquivo não entram.",
            projecao2027:
              d.placar.valorEmJogo2027 !== null
                ? `Projeção para 2027: ${formatarDinheiro(d.placar.valorEmJogo2027)} (parcial e simulada: considera só base e desconto)`
                : null,
            notaSimulada: d.placar.simuladas > 0 ? "Notas de 2027 usam alíquota simulada." : null,
            conferido: d.placar.valorConferido
              ? `${formatarDinheiro(d.placar.valorConferido)} de CBS e IBS destacados e conferidos`
              : null,
          }
        : null,
    pendencias: tem("pendencias")
      ? {
          vazio: d.placar.abertas === 0 ? "Nenhuma pendência aberta nesta competência" : null,
          itens: d.causas.map((c) => {
            const t = textoDaCausa(
              { codigo: c.codigo, titulo: c.titulo, orientacao: c.orientacao },
              d.linguagem,
            );
            return {
              quantidade: plural(c.notasAbertas, "nota", "notas"),
              titulo: t.titulo,
              comoCorrigir: t.comoCorrigir,
              severidade: d.linguagem === "dono" ? SEVERIDADE_DONO[c.severidade] : c.severidade,
              valor:
                c.valorEmJogo && decimalPositivo(c.valorEmJogo)
                  ? formatarDinheiro(c.valorEmJogo)
                  : null,
              simulado: c.simulado,
            };
          }),
          restantes:
            d.causasRestantes > 0 ? `e mais ${plural(d.causasRestantes, "causa", "causas")}` : null,
        }
      : null,
    faltando:
      tem("pendencias") && d.faltando.length > 0
        ? {
            itens: d.faltando.map(descreverFalta),
            restantes: d.faltandoRestantes > 0 ? `e mais ${n(d.faltandoRestantes)}` : null,
          }
        : null,
    recado: d.recado ? { texto: d.recado.texto, assinatura: d.escritorio.nome } : null,
    anexo: tem("anexo_de_notas")
      ? {
          linhas: d.notas.map((x) => ({
            modelo: MODELO[x.modelo]!,
            numero: x.numero,
            serie: x.serie ?? "-",
            emitidaEm: formatarData(x.emitidaEm),
            situacao: "pendência aberta",
            severidade: x.piorSeveridade
              ? d.linguagem === "dono"
                ? SEVERIDADE_DONO[x.piorSeveridade]
                : x.piorSeveridade
              : "-",
          })),
          restantes: d.notasRestantes > 0 ? `e mais ${n(d.notasRestantes)}` : null,
        }
      : null,
    avisos: [
      ...(d.avisos.includes("logo_omitido")
        ? ["O logo do escritório não pôde ser usado; entraram as iniciais."]
        : []),
      ...(d.avisos.includes("nome_ocultado")
        ? ["O nome do cliente foi ocultado por ser dado de pessoa física."]
        : []),
    ],
    rodape: [
      `Conferido com os motores oficiais da Receita Federal${d.versoes.motor ? ` (versão ${d.versoes.motor})` : ""}`,
      `Regras Conforma versão ${d.versoes.regras}`,
      `Dados de ${formatarDataEHora(d.retratoEm)}`,
    ],
  };
}
