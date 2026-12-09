const definirRota = (_opcoes: unknown, fn: () => Promise<unknown>) => fn;

export const GET = definirRota({ regra: "leitura" }, async () => new Response());
