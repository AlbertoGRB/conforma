/** Chaves do TanStack Query que mais de uma feature precisa invalidar ou ler. */
export const CHAVES = {
  eu: ["eu"] as const,
  escritorio: ["escritorio"] as const,
  equipe: ["equipe"] as const,
  clientes: ["clientes"] as const,
  cliente: (id: string) => ["clientes", "detalhe", id] as const,
  contatos: (clienteId: string) => ["clientes", "contatos", clienteId] as const,
};
