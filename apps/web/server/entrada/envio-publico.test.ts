import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "../dependencias";
import { criarFalsas, ESCRITORIO_A, type Falsas } from "../testes/falsas";
import { hashDoToken, novoToken } from "../token";
import { usarDependenciasDaEntrada } from "./dependencias";
import { paginaDeEnvio, receberEnvioPeloLink } from "./envio-publico";
import { criarFalsasDaEntrada, type FalsasDaEntrada } from "./testes/falsas";

let base: Falsas;
let entrada: FalsasDaEntrada;
let token: string;

beforeEach(() => {
  base = criarFalsas();
  entrada = criarFalsasDaEntrada(base);
  usarDependencias(base);
  usarDependenciasDaEntrada(entrada);
  token = novoToken();
  entrada.dados.links.push({
    id: "9a000000-0000-4000-8000-000000000001",
    escritorioId: ESCRITORIO_A,
    clienteId: "ca000000-0000-4000-8000-000000000001",
    tokenHash: hashDoToken(token),
    expiraEm: new Date(base.agora().getTime() + 86_400_000).toISOString(),
    revogadoEm: null,
    criadoEm: base.agora().toISOString(),
    criadoPor: "a1000000-0000-4000-8000-000000000001",
  });
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaEntrada(null);
});

function formulario() {
  const f = new FormData();
  f.append("arquivos", new File(["<nota/>"], "nota.xml", { type: "text/xml" }));
  return f;
}

describe("envio pelo link público", () => {
  it("conta ativa recebe o arquivo", async () => {
    await receberEnvioPeloLink(token, formulario(), "req-1");
    expect(entrada.dados.lotesRecebidos).toHaveLength(1);
    expect(entrada.armazenados.size).toBe(1);
  });

  it.each(["suspensa", "cancelada"] as const)(
    "conta %s: Link indisponível, sem ler o Storage nem gravar",
    async (situacao) => {
      base.plano.situacao = situacao;
      await expect(receberEnvioPeloLink(token, formulario(), "req-1")).rejects.toMatchObject({
        codigo: "NAO_ENCONTRADO",
        message: "Link indisponível.",
      });
      expect(entrada.armazenados.size).toBe(0);
      expect(entrada.dados.lotesRecebidos).toHaveLength(0);
    },
  );

  it("a página do link responde igual à de link inexistente quando a conta está suspensa", async () => {
    base.plano.situacao = "suspensa";
    const suspensa = await paginaDeEnvio(token).catch((e) => e);
    const inexistente = await paginaDeEnvio(novoToken()).catch((e) => e);
    expect(suspensa.codigo).toBe("NAO_ENCONTRADO");
    expect(suspensa.message).toBe(inexistente.message);
  });
});
