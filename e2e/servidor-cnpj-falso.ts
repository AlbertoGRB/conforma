import { createServer } from "node:http";

/**
 * Servidor falso das fontes de CNPJ, só para o e2e. Responde no desenho da BrasilAPI para qualquer
 * CNPJ pedido; as outras duas fontes dão 503 para provar que a cadeia cai para a primeira que responde.
 * `GET /chamadas` lista o que foi pedido, para o teste conferir que a consulta passou por aqui.
 */
const porta = Number(process.env.PORTA_DO_CNPJ_FALSO ?? 4010);
const chamadas: string[] = [];

function responder(resposta: import("node:http").ServerResponse, status: number, corpo: unknown) {
  resposta.writeHead(status, { "content-type": "application/json" });
  resposta.end(JSON.stringify(corpo));
}

createServer((pedido, resposta) => {
  const caminho = new URL(pedido.url ?? "/", "http://localhost").pathname;
  if (caminho === "/saude") return responder(resposta, 200, { ok: true });
  if (caminho === "/chamadas") return responder(resposta, 200, chamadas);

  const [fonte, cnpj] = caminho.split("/").filter(Boolean);
  chamadas.push(`${fonte}/${cnpj}`);
  if (fonte !== "brasilapi" || !cnpj) return responder(resposta, 503, { erro: "fora do ar" });

  return responder(resposta, 200, {
    cnpj,
    razao_social: `EMPRESA TESTE ${cnpj} LTDA`,
    nome_fantasia: `FANTASIA TESTE ${cnpj.slice(0, 8)}`,
    uf: "SP",
    codigo_municipio_ibge: 3550308,
    descricao_situacao_cadastral: "ATIVA",
    opcao_pelo_simples: true,
    opcao_pelo_mei: false,
  });
}).listen(porta, "127.0.0.1");
