import type { Severidade } from "@conforma/dominio/analise";
import type { Cliente } from "@/shared/contratos/v1";
import type {
  AnaliseDaNota,
  Causa,
  NotaAnalisada,
  Placar,
  ResumoDaCarteira,
  ResumoDoCliente,
} from "@/shared/contratos/v1-analise";
import { formatarData } from "@/shared/lib/formatacao";
import { formatarReais } from "@/shared/lib/formatar-decimal";
import { ROTULO_ENQUADRAMENTO, ROTULO_REGIME } from "@/shared/lib/rotulos";

/**
 * O que a tela mostra, em linhas de texto para o assistente (spec 019). Nada de CNPJ, chave de
 * acesso nem contato: só o que ajuda a explicar a tela. `nomes` volta junto para a redução trocar
 * cada nome por marcador antes de ir para a IA.
 */
export type FatosDaTela = { fatos: string[]; nomes: string[] };

const MAXIMO_DE_LINHAS = 10;

const SEVERIDADE: Record<Severidade, string> = {
  bloqueia: "Bloqueia",
  corrigir: "Corrigir",
  revisar: "Revisar",
};

const RESULTADO: Record<NotaAnalisada["resultado"], string> = {
  conforme: "Conforme",
  com_pendencia: "Com pendência",
  nao_apurado: "Não apurado (para conferir à mão)",
  fora_da_reforma: "Fora da reforma",
  sem_analise: "Ainda sem análise",
};

const MODELO: Record<NotaAnalisada["modelo"], string> = {
  nfe: "NF-e",
  nfce: "NFC-e",
  nfse: "NFS-e",
};

const ESPERA: Record<NonNullable<AnaliseDaNota["espera"]>, string> = {
  na_fila: "a nota entrou na fila e ainda não foi conferida",
  cliente_pausado: "o cliente está pausado",
  conta_sem_acesso: "a conta do escritório está sem acesso à análise",
  nao_analisavel: "a nota não pode ser conferida pelo motor",
};

const mesAno = (competencia: string) => `${competencia.slice(5, 7)}/${competencia.slice(0, 4)}`;

function conformidade(bp: number | null): string {
  if (bp === null) return "sem nota conferida no período";
  return `${(bp / 100).toFixed(1).replace(".", ",")}%`;
}

function fatosDoPlacar(p: Placar): string[] {
  const s = p.porSeveridade;
  return [
    `Competência: ${p.competencia ? mesAno(p.competencia) : "todas"}`,
    `Notas conferidas: ${p.notasConferidas} (conformes: ${p.conformes}, com problema: ${p.comProblema})`,
    `Conformidade: ${conformidade(p.conformidadeBp)}`,
    `Pendências abertas: ${p.abertas} (Bloqueia: ${s.bloqueia.abertas}, Corrigir: ${s.corrigir.abertas}, Revisar: ${s.revisar.abertas})`,
    `Causas abertas: ${p.causasAbertas}`,
    `Notas para conferir à mão (não apuradas): ${p.naoApuradas}`,
    `Notas simuladas: ${p.simuladas}`,
    `Notas fora da reforma: ${p.foraDaReforma}`,
    `Notas ainda sem análise: ${p.semAnalise}`,
    `Notas faltando: ${p.notasFaltando}`,
    `Valor em jogo: ${formatarReais(p.valorEmJogo)}`,
    ...(p.valorEmJogo2027
      ? [`Valor em jogo com a alíquota de 2027: ${formatarReais(p.valorEmJogo2027)}`]
      : []),
  ];
}

export function fatosDoPainel(resumo: ResumoDaCarteira): FatosDaTela {
  return { fatos: fatosDoPlacar(resumo.geral), nomes: [] };
}

export function fatosDoCliente(cliente: Cliente, resumo: ResumoDoCliente | null): FatosDaTela {
  const fantasia =
    cliente.nomeFantasia && cliente.nomeFantasia !== cliente.razaoSocial
      ? ` (nome fantasia ${cliente.nomeFantasia})`
      : "";
  const fatos = [
    `Cliente: ${cliente.razaoSocial}${fantasia}`,
    `Regime: ${cliente.regime ? ROTULO_REGIME[cliente.regime] : "não informado"}`,
    `Enquadramento: ${cliente.enquadramento ? ROTULO_ENQUADRAMENTO[cliente.enquadramento] : "não informado"}`,
    ...(cliente.responsavel ? [`Responsável no escritório: ${cliente.responsavel.nome}`] : []),
    ...(resumo
      ? fatosDoPlacar(resumo.placar)
      : ["Ainda não há notas conferidas deste cliente no período."]),
  ];
  const nomes = [cliente.razaoSocial, cliente.nomeFantasia, cliente.responsavel?.nome].filter(
    (n): n is string => Boolean(n),
  );
  return { fatos, nomes };
}

const onde = (item: number | null, campo: string | null) =>
  `${item === null ? "na nota inteira" : `no item ${item}`}${campo ? `, campo ${campo}` : ""}`;

export function fatosDaNota(a: AnaliseDaNota): FatosDaTela {
  const n = a.nota;
  const abertas = a.pendencias.filter((p) => p.situacao === "aberta");
  const fatos = [
    `Nota: ${MODELO[n.modelo]} número ${n.numero}${n.serie ? `, série ${n.serie}` : ""}, emitida em ${formatarData(n.emitidaEm)}`,
    `Cliente: ${n.clienteNome}`,
    `Valor total: ${formatarReais(n.valorTotal)}`,
    `Resultado: ${RESULTADO[n.resultado]}`,
    ...(n.simulado
      ? ["A análise usou a alíquota de referência de 2027 (resultado simulado)."]
      : []),
    ...(a.espera ? [`Análise: esperando, porque ${ESPERA[a.espera]}`] : []),
    `Pendências abertas: ${abertas.length}`,
    ...abertas.slice(0, MAXIMO_DE_LINHAS).map((p) => {
      const d = p.descricao;
      return `Pendência ${SEVERIDADE[p.severidade]} ${onde(p.item, p.campo)}: ${d.titulo}. O que está errado: ${d.oQueEstaErrado} Impacto: ${d.impacto} O que fazer: ${d.orientacao}`;
    }),
    ...a.naoApurado
      .slice(0, MAXIMO_DE_LINHAS)
      .map((x) => `Não apurado ${onde(x.item, null)}: ${x.descricao}`),
  ];
  return { fatos, nomes: [n.clienteNome] };
}

export function fatosDasPendencias(causas: Causa[], total: number): FatosDaTela {
  const mostradas = causas.slice(0, MAXIMO_DE_LINHAS);
  const fatos = [
    `Causas abertas: ${total}`,
    ...mostradas.map((c) => {
      const valor = c.valorEmJogo ? `, valor em jogo ${formatarReais(c.valorEmJogo)}` : "";
      const simulada = c.simulado ? " (simulada)" : "";
      return `Causa ${SEVERIDADE[c.severidade]}${simulada} do cliente ${c.clienteNome}: ${c.exemplo.titulo}. ${c.notasAbertas} notas abertas${valor}.`;
    }),
    ...(total > mostradas.length
      ? [`Outras ${total - mostradas.length} causas não aparecem aqui.`]
      : []),
  ];
  return { fatos, nomes: [...new Set(mostradas.map((c) => c.clienteNome))] };
}
