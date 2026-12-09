import { expect, request } from "@playwright/test";

const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";

type Mensagem = { assunto: string; texto: string; html: string };

/** Espera o e-mail chegar ao Mailpit do Supabase local (pela API dele) e devolve o assunto, o texto e o HTML. */
export async function esperarEmail(para: string, trecho: string): Promise<Mensagem> {
  const api = await request.newContext({ baseURL: MAILPIT });
  try {
    let achada: Mensagem | undefined;
    await expect
      .poll(
        async () => {
          const busca = await api.get("/api/v1/search", { params: { query: `to:"${para}"` } });
          const { messages = [] } = (await busca.json()) as {
            messages?: { ID: string; Subject: string }[];
          };
          for (const resumo of messages) {
            const detalhe = await api.get(`/api/v1/message/${resumo.ID}`);
            const { Text: texto = "", HTML: html = "" } = (await detalhe.json()) as {
              Text?: string;
              HTML?: string;
            };
            if (resumo.Subject.includes(trecho) || texto.includes(trecho)) {
              achada = { assunto: resumo.Subject, texto, html };
              return true;
            }
          }
          return false;
        },
        { message: `e-mail para ${para} com "${trecho}"`, timeout: 30_000 },
      )
      .toBe(true);
    return achada!;
  } finally {
    await api.dispose();
  }
}

/** O primeiro link (href do HTML, ou endereço solto no texto) que contém o trecho pedido. */
export function linkDoEmail(mensagem: Mensagem, trecho: string): string {
  const doHtml = [...mensagem.html.matchAll(/href="([^"]+)"/g)].map((m) =>
    m[1]!.replaceAll("&amp;", "&"),
  );
  const doTexto = mensagem.texto.match(/https?:\/\/[^\s"<>)\]]+/g) ?? [];
  const link = [...doHtml, ...doTexto].find((l) => l.includes(trecho));
  if (!link) throw new Error(`Nenhum link com "${trecho}" no e-mail "${mensagem.assunto}"`);
  return link;
}
