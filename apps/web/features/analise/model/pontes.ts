import { enderecoDaNota, enderecoDoAviso, enderecoDosRelatorios } from "@/shared/lib/enderecos";

/**
 * Caminhos das telas que outras frentes entregam, montados pelos endereços de `shared/lib`.
 * Desligada (`ativa: false`), a ponte vira texto "em breve".
 */
export type Ponte<Args extends unknown[]> = { ativa: boolean; caminho: (...args: Args) => string };

export const PONTES = {
  nota: { ativa: true, caminho: enderecoDaNota } as Ponte<[string]>,
  avisarCliente: {
    ativa: true,
    caminho: (clienteId: string, causaId?: string, notaId?: string) =>
      enderecoDoAviso(clienteId, {
        causaIds: causaId ? [causaId] : [],
        ...(notaId ? { notaId } : {}),
      }),
  } as Ponte<[string, string?, string?]>,
  relatorioDoCliente: {
    ativa: true,
    caminho: (clienteId: string, competencia: string) =>
      enderecoDosRelatorios(competencia, clienteId),
  } as Ponte<[string, string]>,
  relatorios: {
    ativa: true,
    caminho: (competencia: string) => enderecoDosRelatorios(competencia),
  } as Ponte<[string]>,
  importar: { ativa: true, caminho: () => "/importar" } as Ponte<[]>,
  linkDeEnvio: {
    ativa: true,
    caminho: (clienteId: string) => `/clientes/${clienteId}?aba=link-de-envio`,
  } as Ponte<[string]>,
};
