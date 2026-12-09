import { createServer, type Server, type ServerResponse } from "node:http";

function responderJson(resposta: ServerResponse, status: number, corpo: unknown): void {
  resposta.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  resposta.end(JSON.stringify(corpo));
}

export function criarServidor(): Server {
  return createServer((requisicao, resposta) => {
    const caminho = (requisicao.url ?? "").split("?")[0];

    if (requisicao.method === "GET" && caminho === "/saude") {
      responderJson(resposta, 200, { dados: { ok: true } });
      return;
    }

    responderJson(resposta, 404, {
      erro: { codigo: "NAO_ENCONTRADO", mensagem: "Rota não encontrada." },
    });
  });
}

if (import.meta.main) {
  const porta = Number(process.env["PORT"] ?? 3001);
  criarServidor().listen(porta, () => {
    console.log(JSON.stringify({ evento: "worker_iniciado", porta }));
  });

  // Sem banco configurado (CI do esqueleto, prova local da rota de saúde) o worker só responde /saude.
  if (process.env["SUPABASE_URL"]) {
    const { criarClienteDoBanco, criarFilaPeloBanco } = await import("./adaptadores/banco.ts");
    const { criarMensageiro } = await import("./mensagens/mensageiro.ts");
    const { montarConsumidores } = await import("./modulos.ts");
    const { iniciarConsumidores } = await import("./fila.ts");
    const { registrarNoConsole } = await import("./log.ts");
    const banco = criarClienteDoBanco();
    const fila = criarFilaPeloBanco(banco);
    const base = {
      banco,
      fila,
      mensageiro: criarMensageiro(),
      log: registrarNoConsole,
      agora: () => new Date(),
    };
    const laco = iniciarConsumidores(fila, montarConsumidores(base), registrarNoConsole);
    process.once("SIGTERM", () => void laco.parar().then(() => process.exit(0)));
  }
}
