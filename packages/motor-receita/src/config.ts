export interface ConfigMotor {
  regimeUrl: string;
  simplesUrl: string;
  timeoutMs: number;
  concorrencia: number;
}

function lerOrigem(env: Record<string, string | undefined>, nome: string): string {
  const bruto = env[nome]?.trim();
  if (!bruto) throw new Error(`${nome} é obrigatória: o adaptador dos motores não sobe sem ela.`);
  let url: URL;
  try {
    url = new URL(bruto);
  } catch {
    throw new Error(`${nome} não é uma URL válida.`);
  }
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    throw new Error(`${nome} deve ser só a origem (protocolo, host e porta), sem caminho.`);
  }
  return url.origin;
}

function lerInteiroPositivo(
  env: Record<string, string | undefined>,
  nome: string,
  padrao: number,
): number {
  const bruto = env[nome]?.trim();
  if (bruto === undefined || bruto === "") return padrao;
  if (!/^\d+$/.test(bruto) || Number(bruto) < 1) {
    throw new Error(`${nome} deve ser um inteiro maior que zero.`);
  }
  return Number(bruto);
}

export function lerConfig(env: Record<string, string | undefined> = process.env): ConfigMotor {
  return {
    regimeUrl: lerOrigem(env, "MOTOR_REGIME_URL"),
    simplesUrl: lerOrigem(env, "MOTOR_SIMPLES_URL"),
    timeoutMs: lerInteiroPositivo(env, "MOTOR_TIMEOUT_MS", 10_000),
    concorrencia: lerInteiroPositivo(env, "MOTOR_CONCORRENCIA", 8),
  };
}
