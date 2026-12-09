import { describe, expect, it, vi } from "vitest";
import { verificarTurnstile } from "./turnstile";

const SEGREDO_QUE_PASSA = "1x0000000000000000000000000000000AA";
const SEGREDO_QUE_FALHA = "2x0000000000000000000000000000000AA";

/** Imita o siteverify da Cloudflare: as chaves de teste decidem o resultado. */
function siteverifyFalso() {
  return vi.fn(async (_url: string | URL | Request, inicio?: RequestInit) => {
    const corpo = new URLSearchParams(String(inicio?.body));
    const passa = corpo.get("secret") === SEGREDO_QUE_PASSA && !!corpo.get("response");
    return Response.json({ success: passa });
  });
}

describe("verificarTurnstile", () => {
  it("passa com o segredo de teste que sempre aprova", async () => {
    const fetchFalso = siteverifyFalso();
    const ok = await verificarTurnstile("XXXX.DUMMY.TOKEN.XXXX", "203.0.113.9", {
      segredo: SEGREDO_QUE_PASSA,
      fetch: fetchFalso,
    });
    expect(ok).toBe(true);
    const [url, inicio] = fetchFalso.mock.calls[0]!;
    expect(String(url)).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const corpo = new URLSearchParams(String(inicio?.body));
    expect(corpo.get("remoteip")).toBe("203.0.113.9");
  });

  it("recusa com o segredo de teste que sempre falha", async () => {
    const ok = await verificarTurnstile("token", "203.0.113.9", {
      segredo: SEGREDO_QUE_FALHA,
      fetch: siteverifyFalso(),
    });
    expect(ok).toBe(false);
  });

  it("recusa token vazio sem chamar a Cloudflare", async () => {
    const fetchFalso = siteverifyFalso();
    expect(
      await verificarTurnstile("", "1.1.1.1", { segredo: SEGREDO_QUE_PASSA, fetch: fetchFalso }),
    ).toBe(false);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("recusa quando falta o segredo", async () => {
    const ok = await verificarTurnstile("token", "1.1.1.1", {
      segredo: "",
      fetch: siteverifyFalso(),
    });
    expect(ok).toBe(false);
  });

  it("recusa quando a Cloudflare cai ou demora", async () => {
    const quebrado = vi.fn(async () => {
      throw new Error("rede fora");
    });
    expect(
      await verificarTurnstile("t", "1.1.1.1", { segredo: SEGREDO_QUE_PASSA, fetch: quebrado }),
    ).toBe(false);
    const erro500 = vi.fn(async () => new Response("x", { status: 500 }));
    expect(
      await verificarTurnstile("t", "1.1.1.1", {
        segredo: SEGREDO_QUE_PASSA,
        fetch: erro500,
        esperar: async () => {},
      }),
    ).toBe(false);
  });

  it("tenta de novo uma vez quando a Cloudflare cai, com a mesma chave de idempotência", async () => {
    const passa = siteverifyFalso();
    const chamadas: URLSearchParams[] = [];
    const cai1Vez = vi.fn(async (url: string | URL | Request, inicio?: RequestInit) => {
      chamadas.push(new URLSearchParams(String(inicio?.body)));
      if (chamadas.length === 1) throw new TypeError("fetch failed");
      return passa(url, inicio);
    });
    const ok = await verificarTurnstile("XXXX.DUMMY.TOKEN.XXXX", "1.1.1.1", {
      segredo: SEGREDO_QUE_PASSA,
      fetch: cai1Vez,
      esperar: async () => {},
    });
    expect(ok).toBe(true);
    expect(cai1Vez).toHaveBeenCalledTimes(2);
    const [primeira, segunda] = chamadas.map((c) => c.get("idempotency_key"));
    expect(primeira).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(segunda).toBe(primeira);
  });

  it("tenta de novo quando a Cloudflare responde erro (429 ou 5xx)", async () => {
    const passa = siteverifyFalso();
    let vezes = 0;
    const ocupada = vi.fn(async (url: string | URL | Request, inicio?: RequestInit) =>
      (vezes += 1) === 1 ? new Response("ocupada", { status: 503 }) : passa(url, inicio),
    );
    const ok = await verificarTurnstile("t", "1.1.1.1", {
      segredo: SEGREDO_QUE_PASSA,
      fetch: ocupada,
      esperar: async () => {},
    });
    expect(ok).toBe(true);
    expect(ocupada).toHaveBeenCalledTimes(2);
  });

  it("não tenta de novo quando a Cloudflare responde que não é uma pessoa", async () => {
    const fetchFalso = siteverifyFalso();
    const ok = await verificarTurnstile("t", "1.1.1.1", {
      segredo: SEGREDO_QUE_FALHA,
      fetch: fetchFalso,
      esperar: async () => {},
    });
    expect(ok).toBe(false);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("desiste depois da segunda falha: no máximo duas chamadas", async () => {
    const sempreCai = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const ok = await verificarTurnstile("t", "1.1.1.1", {
      segredo: SEGREDO_QUE_PASSA,
      fetch: sempreCai,
      esperar: async () => {},
    });
    expect(ok).toBe(false);
    expect(sempreCai).toHaveBeenCalledTimes(2);
  });
});
