import {
  enquadramento,
  regime,
  situacaoCliente,
  type Enquadramento,
  type Regime,
  type SituacaoCliente,
} from "@/shared/contratos/v1";

export type FiltrosDeClientes = {
  q?: string | undefined;
  responsavel?: string | undefined;
  regime?: Regime | undefined;
  enquadramento?: Enquadramento | undefined;
  situacao?: SituacaoCliente | undefined;
  pagina: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Os filtros da lista de cadastro. O texto de busca (`q`) nunca é lido da URL: só vai para a API. */
export function filtrosDaUrl(params: URLSearchParams): FiltrosDeClientes {
  const filtros: FiltrosDeClientes = { pagina: 1 };

  const responsavel = params.get("responsavel");
  if (responsavel && UUID.test(responsavel)) filtros.responsavel = responsavel;

  const regimeLido = regime.safeParse(params.get("regime"));
  if (regimeLido.success) filtros.regime = regimeLido.data;

  const enquadramentoLido = enquadramento.safeParse(params.get("enquadramento"));
  if (enquadramentoLido.success) filtros.enquadramento = enquadramentoLido.data;

  const situacaoLida = situacaoCliente.safeParse(params.get("situacao"));
  if (situacaoLida.success) filtros.situacao = situacaoLida.data;

  const pagina = Number(params.get("pagina"));
  if (Number.isInteger(pagina) && pagina > 1) filtros.pagina = pagina;

  return filtros;
}

export function paraQueryString(filtros: FiltrosDeClientes): string {
  const params = new URLSearchParams();
  const q = filtros.q?.trim();
  if (q) params.set("q", q);
  if (filtros.responsavel) params.set("responsavel", filtros.responsavel);
  if (filtros.regime) params.set("regime", filtros.regime);
  if (filtros.enquadramento) params.set("enquadramento", filtros.enquadramento);
  if (filtros.situacao) params.set("situacao", filtros.situacao);
  if (filtros.pagina > 1) params.set("pagina", String(filtros.pagina));
  return params.toString();
}

export function temFiltro(filtros: FiltrosDeClientes): boolean {
  return Boolean(
    filtros.q || filtros.responsavel || filtros.regime || filtros.enquadramento || filtros.situacao,
  );
}
