import { afterEach, describe, expect, it, vi } from "vitest";
import emailWorker from "../../../../deploy/email-entrada/worker.ts";
import { criarCaixaCloudflare } from "./cloudflare";

// O Email Worker roda na Cloudflare e o adaptador no servidor: este teste prova que um assina do
// jeito que o outro confere, com o anexo chegando inteiro.

const SEGREDO = "segredo-de-teste-do-email";
const WEBHOOK = "https://conforma.test/api/v1/webhooks/email";

const emailCru = [
  "From: Emissor <emissor@exemplo.test>",
  "To: notas+abc@entrada.conforma.test",
  "Subject: Nota fiscal",
  "Message-ID: <msg-1@exemplo.test>",
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="limite"',
  "",
  "--limite",
  "Content-Type: text/plain; charset=utf-8",
  "",
  "Segue a nota.",
  "--limite",
  'Content-Type: application/xml; name="nota.xml"',
  'Content-Disposition: attachment; filename="nota.xml"',
  "",
  "<nfeProc><NFe/></nfeProc>",
  "--limite--",
  "",
].join("\r\n");

function mensagem(conteudo: string, tamanho = conteudo.length) {
  const rejeicoes: string[] = [];
  return {
    rejeicoes,
    m: {
      to: "  Notas+ABC@Entrada.Conforma.test ",
      raw: new Response(conteudo).body!,
      rawSize: tamanho,
      setReject: (motivo: string) => rejeicoes.push(motivo),
    },
  };
}

function capturarFetch(status = 200) {
  const pedidos: Request[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      pedidos.push(new Request(url, init));
      return new Response(null, { status });
    }),
  );
  return pedidos;
}

afterEach(() => vi.unstubAllGlobals());

describe("Email Worker da entrada de notas", () => {
  it("assina do jeito que o servidor confere, e o anexo XML chega inteiro", async () => {
    const pedidos = capturarFetch();
    await emailWorker.email(mensagem(emailCru).m, { WEBHOOK_URL: WEBHOOK, SEGREDO_EMAIL: SEGREDO });

    expect(pedidos).toHaveLength(1);
    const pedido = pedidos[0]!;
    expect(pedido.url).toBe(WEBHOOK);
    expect(pedido.headers.get("x-conforma-para")).toBe("notas+abc@entrada.conforma.test");

    const caixa = criarCaixaCloudflare({ segredo: () => SEGREDO, agora: () => new Date() });
    const recebido = await caixa.validar(pedido);
    expect(recebido).not.toBeNull();
    expect(recebido!.anexos.map((a) => a.nome)).toEqual(["nota.xml"]);
    expect(new TextDecoder().decode(recebido!.anexos[0]!.conteudo)).toBe(
      "<nfeProc><NFe/></nfeProc>",
    );
  });

  it("com outro segredo, o servidor recusa", async () => {
    const pedidos = capturarFetch();
    await emailWorker.email(mensagem(emailCru).m, {
      WEBHOOK_URL: WEBHOOK,
      SEGREDO_EMAIL: "outro-segredo",
    });
    const caixa = criarCaixaCloudflare({ segredo: () => SEGREDO, agora: () => new Date() });
    expect(await caixa.validar(pedidos[0]!)).toBeNull();
  });

  it("e-mail acima de 25 MB é recusado na Cloudflare, sem chamar o servidor", async () => {
    const pedidos = capturarFetch();
    const { m, rejeicoes } = mensagem(emailCru, 25 * 1024 * 1024 + 1);
    await emailWorker.email(m, { WEBHOOK_URL: WEBHOOK, SEGREDO_EMAIL: SEGREDO });
    expect(pedidos).toHaveLength(0);
    expect(rejeicoes).toEqual(["Mensagem maior que 25 MB."]);
  });

  it.each([500, 503, 429])(
    "servidor fora (%i) derruba a entrega, para a Cloudflare avisar o remetente",
    async (status) => {
      capturarFetch(status);
      await expect(
        emailWorker.email(mensagem(emailCru).m, { WEBHOOK_URL: WEBHOOK, SEGREDO_EMAIL: SEGREDO }),
      ).rejects.toThrow(String(status));
    },
  );

  it.each([200, 202, 403, 404])("resposta %i não derruba a entrega", async (status) => {
    capturarFetch(status);
    await expect(
      emailWorker.email(mensagem(emailCru).m, { WEBHOOK_URL: WEBHOOK, SEGREDO_EMAIL: SEGREDO }),
    ).resolves.toBeUndefined();
  });
});
