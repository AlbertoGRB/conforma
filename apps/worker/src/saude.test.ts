import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { criarServidor } from "./servidor.ts";

let servidor: Server | undefined;

async function subir(): Promise<string> {
  servidor = criarServidor();
  await new Promise<void>((ok) => servidor!.listen(0, "127.0.0.1", ok));
  const { port } = servidor.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  if (servidor) await new Promise((ok) => servidor!.close(ok));
  servidor = undefined;
});

describe("worker /saude", () => {
  it("GET /saude responde 200 no envelope da casa", async () => {
    const base = await subir();
    const resposta = await fetch(`${base}/saude`);
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toContain("application/json");
    expect(await resposta.json()).toEqual({ dados: { ok: true } });
  });

  it("qualquer outro caminho responde 404 no envelope de erro", async () => {
    const base = await subir();
    const resposta = await fetch(`${base}/outra-coisa`);
    expect(resposta.status).toBe(404);
    const corpo = (await resposta.json()) as { erro: { codigo: string } };
    expect(corpo.erro.codigo).toBe("NAO_ENCONTRADO");
  });

  it("outro método em /saude responde 404", async () => {
    const base = await subir();
    const resposta = await fetch(`${base}/saude`, { method: "POST" });
    expect(resposta.status).toBe(404);
  });
});
