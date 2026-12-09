import { describe, expect, it } from "vitest";
import { criarCanalEvolution } from "./cliente";

// Roda só contra uma Evolution local (deploy/whatsapp/compose.yml) e nunca envia mensagem de verdade.
// Sem EVOLUTION_URL fica pulado: a CI não sobe container.
describe.skipIf(!process.env["EVOLUTION_URL"])("contrato com a Evolution local", () => {
  const canal = () =>
    criarCanalEvolution({
      url: process.env["EVOLUTION_URL"] ?? "",
      chaveApi: process.env["EVOLUTION_API_KEY"] ?? "",
    });
  const nome = `conforma-contrato-${Date.now().toString(36)}`;

  it("cria a instância, entrega um QR, informa a situação e desconecta", async () => {
    const { token } = await canal().criarInstancia(nome, {
      url: `http://host.docker.internal:3000/api/v1/webhooks/whatsapp/${nome}`,
      segredo: "segredo-de-contrato",
    });
    expect(token.length).toBeGreaterThan(8);
    try {
      const qr = await canal().qrCode(nome);
      expect("qr" in qr ? qr.qr.startsWith("data:image") : qr.conectado).toBe(true);
      expect(await canal().situacao(nome)).toBe("aguardando_qr");
    } finally {
      await canal().desconectar(nome);
    }
    expect(await canal().situacao(nome)).toBe("desconectado");
  });
});
