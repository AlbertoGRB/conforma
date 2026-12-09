// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ListaDeClientes } from "@/features/clientes/ui/lista-de-clientes";
import { TelaDePendencias } from "@/features/pendencias/ui/tela-de-pendencias";
import { comPaginacao, simularApi } from "@/shared/testes/api-simulada";
import { clienteExemplo, equipeExemplo, euExemplo } from "@/shared/testes/exemplos";
import {
  catalogoExemplo,
  causaExemplo,
  notaAnalisadaExemplo,
  placarExemplo,
  resumoDoClienteExemplo,
} from "@/shared/testes/exemplos-analise";
import { renderizarComConsultas } from "@/shared/testes/renderizar";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), parametros: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => navegar,
  usePathname: () => "/pendencias",
  useSearchParams: () => new URLSearchParams(navegar.parametros),
}));

const RAIZ = join(import.meta.dirname, "../../");
const PASTAS = ["analise", "painel", "pendencias", "busca", "clientes"].map((p) => `features/${p}`);
const ARQUIVOS_NOVOS = ["dialogo", "barras-por-mes", "selo-de-severidade"].map(
  (n) => `shared/ui/${n}.tsx`,
);

function fontes(): string[] {
  const saida: string[] = [];
  const andar = (dir: string) => {
    for (const nome of readdirSync(dir)) {
      const caminho = join(dir, nome);
      if (statSync(caminho).isDirectory()) andar(caminho);
      else if (/\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome)) saida.push(caminho);
    }
  };
  for (const p of PASTAS) andar(join(RAIZ, p));
  for (const a of ARQUIVOS_NOVOS) saida.push(join(RAIZ, a));
  return saida;
}

describe("fronteira de imports das pastas novas", () => {
  const todos = fontes().map((f) => ({
    f: relative(RAIZ, f).replaceAll("\\", "/"),
    s: readFileSync(f, "utf8"),
  }));

  it("sem @supabase, sem console e sem dangerouslySetInnerHTML", () => {
    for (const { f, s } of todos) {
      expect(s, f).not.toMatch(/@supabase\//);
      expect(s, f).not.toMatch(/\bconsole\./);
      expect(s, f).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });

  it("uma feature só importa o índice de outra (exceção: busca e sessão usam caminhos diretos da análise para não fechar ciclo)", () => {
    for (const { f, s } of todos) {
      const dona = /^features\/([a-z-]+)\//.exec(f)?.[1];
      for (const m of s.matchAll(/from "@\/features\/([a-z-]+)\/([^"]+)"/g)) {
        if (m[1] === dona) continue;
        const permitido = dona === "busca" && m[1] === "analise";
        expect(permitido, `${f} importa o interior de ${m[1]}/${m[2]}`).toBe(true);
      }
    }
  });
});

const CPF = "123.456.789-09";
const NOME = "Fulano de Tal Fictício";
const CHAVE = "35261112345678000195550010000182041000182041";

describe("sonda de LGPD", () => {
  let console_: ReturnType<typeof vi.spyOn>[];
  beforeEach(() => {
    navegar.parametros = "";
    navegar.push.mockReset();
    navegar.replace.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    console_ = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    console_.forEach((s) => s.mockRestore());
  });

  const sujo = <T extends object>(o: T) => ({ ...o, cpf: CPF, nomeDaPessoa: NOME, chave: CHAVE });

  function varrer(texto: string) {
    expect(texto).not.toContain(CPF);
    expect(texto).not.toContain(NOME);
    expect(texto).not.toContain(CHAVE);
    expect(
      JSON.stringify([...Object.entries(localStorage), ...Object.entries(sessionStorage)]),
    ).not.toMatch(/123\.456|Fulano|3526111234/);
    expect(JSON.stringify([navegar.push.mock.calls, navegar.replace.mock.calls])).not.toMatch(
      /123\.456|Fulano|3526111234/,
    );
    expect(console_.every((s) => s.mock.calls.length === 0)).toBe(true);
  }

  it("a tela de pendências não imprime campos que a API não deveria mandar", async () => {
    navegar.parametros = "aba=a-conferir";
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
      "GET /api/v1/plano": { corpo: { dados: { conta: { somenteLeitura: false } } } },
      "GET /api/v1/analise/resumo": {
        corpo: { dados: { competencia: null, geral: placarExemplo() } },
      },
      "GET /api/v1/analise/catalogo": { corpo: { dados: catalogoExemplo } },
      "GET /api/v1/notas": {
        corpo: comPaginacao([
          sujo(notaAnalisadaExemplo({ resultado: "nao_apurado", chaveMascarada: CHAVE })),
        ]),
      },
    });
    const { container } = renderizarComConsultas(<TelaDePendencias />);
    await screen.findByText("Falta a alíquota do Simples");
    await screen.findAllByRole("row");
    varrer(container.textContent ?? "");
    expect(container.innerHTML).not.toContain(CHAVE);
  });

  it("a lista de clientes e a de causas também não", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
      "GET /api/v1/clientes": {
        corpo: comPaginacao(
          [sujo(clienteExemplo)].map((c) => ({ ...c, razaoSocial: "Padaria Teste Ltda" })),
        ),
      },
      "GET /api/v1/analise/clientes": {
        corpo: comPaginacao([
          sujo(resumoDoClienteExemplo(clienteExemplo.id, "Padaria Teste Ltda", placarExemplo())),
        ]),
      },
    });
    const a = renderizarComConsultas(<ListaDeClientes />);
    await screen.findByText("Padaria Teste Ltda");
    varrer(a.container.textContent ?? "");
    a.unmount();

    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
      "GET /api/v1/plano": { corpo: { dados: { conta: { somenteLeitura: false } } } },
      "GET /api/v1/analise/resumo": {
        corpo: { dados: { competencia: null, geral: placarExemplo() } },
      },
      "GET /api/v1/analise/catalogo": { corpo: { dados: catalogoExemplo } },
      "GET /api/v1/causas": { corpo: comPaginacao([sujo(causaExemplo())]) },
    });
    navegar.parametros = "";
    const b = renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    varrer(b.container.textContent ?? "");
  });
});

describe("orçamento de chamadas", () => {
  it("Clientes faz no máximo 8 GET e Pendências no máximo 9", async () => {
    const rotas = {
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/equipe": { corpo: { dados: equipeExemplo } },
      "GET /api/v1/plano": { corpo: { dados: { conta: { somenteLeitura: false } } } },
      "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo]) },
      "GET /api/v1/analise/clientes": { corpo: comPaginacao([]) },
      "GET /api/v1/analise/resumo": {
        corpo: { dados: { competencia: null, geral: placarExemplo() } },
      },
      "GET /api/v1/analise/catalogo": { corpo: { dados: catalogoExemplo } },
      "GET /api/v1/causas": { corpo: comPaginacao([causaExemplo()]) },
    };
    navegar.parametros = "";
    const a = simularApi(rotas);
    const lista = renderizarComConsultas(<ListaDeClientes />);
    await screen.findByRole("link", { name: clienteExemplo.razaoSocial });
    expect(a.pedidos.filter((p) => p.metodo === "GET").length).toBeLessThanOrEqual(8);
    lista.unmount();

    const b = simularApi(rotas);
    renderizarComConsultas(<TelaDePendencias />);
    await screen.findByRole("list", { name: "Causas abertas" });
    expect(b.pedidos.filter((p) => p.metodo === "GET").length).toBeLessThanOrEqual(9);
  });
});
