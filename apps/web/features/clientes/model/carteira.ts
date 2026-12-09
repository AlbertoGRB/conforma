import {
  enquadramento as enquadramentoZod,
  situacaoCliente,
  type Enquadramento,
  type SituacaoCliente,
} from "@/shared/contratos/v1";
import {
  competenciaDaUrl,
  grupoDoCliente,
  type ClienteComPlacar,
  type GrupoDoCliente,
} from "@/features/analise";

export type Ordem = "nome" | "conformidade" | "abertas" | "valor";
export const ORDENS: Ordem[] = ["nome", "conformidade", "abertas", "valor"];
export const ROTULO_DA_ORDEM: Record<Ordem, string> = {
  nome: "Nome",
  conformidade: "Conformidade (menor primeiro)",
  abertas: "Pendências abertas",
  valor: "Valor em jogo",
};
export const GRUPOS_DOS_CHIPS: { grupo: GrupoDoCliente | "todos"; rotulo: string }[] = [
  { grupo: "todos", rotulo: "Todos" },
  { grupo: "bloqueio", rotulo: "Com bloqueio" },
  { grupo: "pendencia", rotulo: "Com pendência" },
  { grupo: "para_conferir", rotulo: "Para conferir à mão" },
  { grupo: "conforme", rotulo: "Conformes" },
  { grupo: "sem_notas", rotulo: "Sem notas no mês" },
];

export type FiltrosDaCarteira = {
  enquadramento?: Enquadramento | undefined;
  responsavel?: string | undefined;
  situacao?: SituacaoCliente | undefined;
  grupo: GrupoDoCliente | "todos";
  ordem: Ordem;
  pagina: number;
  competencia: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GRUPOS = ["sem_dados", "sem_notas", "bloqueio", "pendencia", "para_conferir", "conforme"];

/** Texto de busca nunca vai para a URL (razão social de MEI é nome de pessoa). */
export function carteiraDaUrl(
  params: URLSearchParams,
  competenciaPadrao: string,
): FiltrosDaCarteira {
  const enquadramento = enquadramentoZod.safeParse(params.get("enquadramento"));
  const situacao = situacaoCliente.safeParse(params.get("situacao"));
  const responsavel = params.get("responsavel");
  const grupo = params.get("grupo");
  const ordem = params.get("ordem");
  const pagina = Number(params.get("pagina"));
  return {
    enquadramento: enquadramento.success ? enquadramento.data : undefined,
    situacao: situacao.success ? situacao.data : undefined,
    responsavel: responsavel && UUID.test(responsavel) ? responsavel : undefined,
    grupo: grupo && GRUPOS.includes(grupo) ? (grupo as GrupoDoCliente) : "todos",
    ordem: ORDENS.includes(ordem as Ordem) ? (ordem as Ordem) : "nome",
    pagina: Number.isInteger(pagina) && pagina > 1 ? pagina : 1,
    competencia: competenciaDaUrl(params.get("competencia"), competenciaPadrao),
  };
}

export function carteiraParaUrl(f: FiltrosDaCarteira, competenciaPadrao: string): string {
  const p = new URLSearchParams();
  if (f.enquadramento) p.set("enquadramento", f.enquadramento);
  if (f.responsavel) p.set("responsavel", f.responsavel);
  if (f.situacao) p.set("situacao", f.situacao);
  if (f.grupo !== "todos") p.set("grupo", f.grupo);
  if (f.ordem !== "nome") p.set("ordem", f.ordem);
  if (f.pagina > 1) p.set("pagina", String(f.pagina));
  if (f.competencia !== competenciaPadrao) p.set("competencia", f.competencia);
  return p.toString();
}

export function temFiltroNaCarteira(f: FiltrosDaCarteira, busca: string): boolean {
  return Boolean(
    busca.trim() || f.enquadramento || f.responsavel || f.situacao || f.grupo !== "todos",
  );
}

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Valor em centavos como bigint, só para ordenar (nunca para mostrar). */
export function centavos(valor: string | null): bigint {
  if (!valor) return 0n;
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(valor);
  if (!m) return 0n;
  const n = BigInt(m[2]! + (m[3] ?? "").padEnd(2, "0").slice(0, 2));
  return m[1] ? -n : n;
}

export type Linha = ClienteComPlacar & { grupo: GrupoDoCliente };

export function filtrarCarteira(
  clientes: ClienteComPlacar[],
  f: FiltrosDaCarteira,
  busca: string,
): { linhas: Linha[]; contagens: Record<GrupoDoCliente | "todos", number> } {
  const termo = semAcento(busca.trim());
  const digitos = busca.replace(/\D/g, "");
  const base: Linha[] = clientes
    .filter(({ cliente: c }) => {
      if (f.enquadramento && c.enquadramento !== f.enquadramento) return false;
      if (f.situacao && c.situacao !== f.situacao) return false;
      if (f.responsavel && c.responsavel?.usuarioId !== f.responsavel) return false;
      if (!termo) return true;
      return (
        semAcento(c.razaoSocial).includes(termo) ||
        semAcento(c.nomeFantasia ?? "").includes(termo) ||
        (digitos.length > 0 && c.cnpj.includes(digitos))
      );
    })
    .map((c) => ({ ...c, grupo: grupoDoCliente(c.resumo?.placar ?? null) }));

  const contagens = { todos: base.length } as Record<GrupoDoCliente | "todos", number>;
  for (const g of GRUPOS) contagens[g as GrupoDoCliente] = 0;
  for (const l of base) contagens[l.grupo] += 1;

  const filtradas = f.grupo === "todos" ? base : base.filter((l) => l.grupo === f.grupo);
  const nome = (l: Linha) => l.cliente.razaoSocial;
  const ordenadas = [...filtradas].sort((a, b) => {
    if (f.ordem === "conformidade") {
      const x = a.resumo?.placar.conformidadeBp ?? Number.POSITIVE_INFINITY;
      const y = b.resumo?.placar.conformidadeBp ?? Number.POSITIVE_INFINITY;
      if (x !== y) return x < y ? -1 : 1;
    } else if (f.ordem === "abertas") {
      const d = (b.resumo?.placar.abertas ?? 0) - (a.resumo?.placar.abertas ?? 0);
      if (d) return d;
    } else if (f.ordem === "valor") {
      const x = centavos(a.resumo?.placar.valorEmJogo ?? null);
      const y = centavos(b.resumo?.placar.valorEmJogo ?? null);
      if (x !== y) return x > y ? -1 : 1;
    }
    return nome(a).localeCompare(nome(b), "pt-BR");
  });
  return { linhas: ordenadas, contagens };
}

export const POR_PAGINA_DA_LISTA = 20;
