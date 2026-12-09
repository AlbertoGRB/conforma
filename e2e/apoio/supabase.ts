import { readFileSync } from "node:fs";

/** Lê uma variável do .env.local do web, o mesmo arquivo de onde o config do Playwright tira a chave do worker. */
function doEnvLocal(nome: string): string {
  const linha = readFileSync("apps/web/.env.local", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${nome}=`));
  if (!linha) throw new Error(`Falta ${nome} em apps/web/.env.local`);
  return linha.slice(nome.length + 1).replace(/^["']|["']$/g, "");
}

/** Coloca a conta de um escritório em `suspensa` pelo banco, com a service_role. Só o escritório do próprio teste. */
export async function suspenderConta(escritorioId: string): Promise<void> {
  const chave = doEnvLocal("SUPABASE_SERVICE_ROLE_KEY");
  const resposta = await fetch(
    `${doEnvLocal("SUPABASE_URL")}/rest/v1/assinatura?escritorio_id=eq.${escritorioId}`,
    {
      method: "PATCH",
      headers: {
        apikey: chave,
        authorization: `Bearer ${chave}`,
        "content-type": "application/json",
        prefer: "return=representation",
      },
      body: JSON.stringify({ situacao: "suspensa" }),
    },
  );
  if (!resposta.ok) throw new Error(`suspender a conta: ${resposta.status}`);
  const linhas = (await resposta.json()) as unknown[];
  if (linhas.length !== 1) throw new Error("suspender a conta: nenhuma assinatura atualizada");
}

/** Notas gravadas para um cliente, lidas direto do banco (service_role): a API ainda não lista notas. */
export async function notasDoCliente(
  clienteId: string,
): Promise<{ id: string; situacao: string }[]> {
  const chave = doEnvLocal("SUPABASE_SERVICE_ROLE_KEY");
  const resposta = await fetch(
    `${doEnvLocal("SUPABASE_URL")}/rest/v1/nota?cliente_id=eq.${clienteId}&select=id,situacao`,
    { headers: { apikey: chave, authorization: `Bearer ${chave}` } },
  );
  if (!resposta.ok) throw new Error(`ler as notas: ${resposta.status}`);
  return (await resposta.json()) as { id: string; situacao: string }[];
}

const ESCRITORIO_DO_SEED = "e0000000-0000-4000-8000-000000000001";
const DONO_DO_SEED = "a0000000-0000-4000-8000-000000000001";
const VERSAO_VIGENTE = "2026-11-24";

/**
 * O banco local já semeado guarda o aceite do Aurora numa versão antiga e todo o time do seed cai na
 * tela "Documentos novos para aceitar". Registra o aceite da versão vigente, uma vez (o seed.sql já
 * nasce com ela, então num banco novo não há o que fazer).
 */
export async function aceitarTermosDoSeed(): Promise<void> {
  const chave = doEnvLocal("SUPABASE_SERVICE_ROLE_KEY");
  const base = `${doEnvLocal("SUPABASE_URL")}/rest/v1/aceite_termos`;
  const cabecalhos = {
    apikey: chave,
    authorization: `Bearer ${chave}`,
    "content-type": "application/json",
  };
  const feitos = await fetch(
    `${base}?escritorio_id=eq.${ESCRITORIO_DO_SEED}&versao=eq.${VERSAO_VIGENTE}&select=documento`,
    { headers: cabecalhos },
  );
  if (!feitos.ok) throw new Error(`ler os aceites do seed: ${feitos.status}`);
  const ja = new Set(((await feitos.json()) as { documento: string }[]).map((l) => l.documento));
  const faltam = ["termos", "privacidade", "dpa"].filter((d) => !ja.has(d));
  if (faltam.length === 0) return;
  const gravou = await fetch(base, {
    method: "POST",
    headers: { ...cabecalhos, prefer: "return=minimal" },
    body: JSON.stringify(
      faltam.map((documento) => ({
        escritorio_id: ESCRITORIO_DO_SEED,
        usuario_id: DONO_DO_SEED,
        documento,
        versao: VERSAO_VIGENTE,
      })),
    ),
  });
  if (!gravou.ok) throw new Error(`gravar os aceites do seed: ${gravou.status}`);
}

/** Enfileira uma rotina do worker, como o pg_cron faria (as rotinas agendadas ficam desligadas no banco local). */
export async function dispararRotina(rotina: string): Promise<void> {
  const chave = doEnvLocal("SUPABASE_SERVICE_ROLE_KEY");
  const resposta = await fetch(`${doEnvLocal("SUPABASE_URL")}/rest/v1/rpc/fila_enviar`, {
    method: "POST",
    headers: {
      apikey: chave,
      authorization: `Bearer ${chave}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ fila: "rotinas", mensagem: { rotina } }),
  });
  if (!resposta.ok) throw new Error(`disparar a rotina ${rotina}: ${resposta.status}`);
}
