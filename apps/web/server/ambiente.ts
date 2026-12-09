export function exigirVariavel(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente ausente: ${nome}`);
  return valor;
}

export const emProducao = () => process.env.NODE_ENV === "production";
