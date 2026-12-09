import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as catalogo } from "@/app/api/v1/analise/catalogo/route";
import { GET as faltando } from "@/app/api/v1/analise/faltando/route";
import { POST as ignorarFaltando } from "@/app/api/v1/analise/faltando/[id]/ignorar/route";
import { POST as reanalisar } from "@/app/api/v1/analise/reanalisar/route";
import { GET as resumo } from "@/app/api/v1/analise/resumo/route";
import { GET as placar } from "@/app/api/v1/clientes/[id]/placar/route";
import { PUT as salvarSimples } from "@/app/api/v1/clientes/[id]/simples/route";
import { GET as causas } from "@/app/api/v1/causas/route";
import { POST as ignorarCausa } from "@/app/api/v1/causas/[id]/ignorar/route";
import { POST as corrigirCausa } from "@/app/api/v1/causas/[id]/corrigir/route";
import { POST as buscar } from "@/app/api/v1/notas/buscar/route";
import { GET as analiseDaNota } from "@/app/api/v1/notas/[id]/analise/route";
import { usarDependencias } from "../dependencias";
import { comParametros, criarFalsas, requisicao, type Falsas } from "../testes/falsas";
import { usarDependenciasDaAnalise } from "./dependencias";
import type { LinhaDaCausa, LinhaDaNota, LinhaDoPlacar, RepositorioDaAnalise } from "./portas";

const ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CHAVE = "35261191000003000180550010000000691000000011";

const linhaDoPlacar = (extra: Partial<LinhaDoPlacar> = {}): LinhaDoPlacar => ({
  cliente_id: ID,
  cliente_nome: "Cliente Teste",
  responsavel_id: null,
  notas_conferidas: 4,
  conformes: 3,
  com_problema: 1,
  abertas: 1,
  corrigidas: 0,
  ignoradas: 0,
  bloqueia_apontadas: 0,
  bloqueia_abertas: 0,
  corrigir_apontadas: 1,
  corrigir_abertas: 1,
  revisar_apontadas: 0,
  revisar_abertas: 0,
  causas_abertas: 1,
  nao_apuradas: 0,
  simuladas: 0,
  fora_da_reforma: 0,
  sem_analise: 0,
  notas_faltando: 0,
  valor_em_jogo_centavos: 12345,
  valor_em_jogo_2027_centavos: 0,
  valor_conferido: "40.00",
  avaliacao_corrigidas: 0,
  avaliacao_discordancia: 0,
  avaliacao_abertas: 1,
  ...extra,
});

const linhaDaCausa: LinhaDaCausa = {
  id: ID,
  clienteId: ID,
  clienteNome: "Cliente Teste",
  codigo: "cbs_diferente",
  severidade: "corrigir",
  simulado: false,
  situacao: "aberta",
  motivoParaIgnorar: null,
  notasAbertas: 1,
  notasTotal: 1,
  pendenciasAbertas: 1,
  pendenciasTotal: 1,
  valorEmJogoCentavos: 200,
  valorEmJogo2027Centavos: null,
  primeiraEmissao: "2026-11-05",
  ultimaEmissao: "2026-11-05",
  baixadaEm: null,
  baixadaPor: null,
  exemplo: { declarado: "1.00", motor: "9.00", unidade: "reais", dados: {} },
};

const linhaDaNota: LinhaDaNota = {
  id: ID,
  clienteId: ID,
  clienteNome: "Cliente Teste",
  modelo: "nfe",
  numero: "691",
  serie: "1",
  chave: CHAVE,
  emitidaEm: "2026-11-05T13:00:00+00:00",
  competencia: "2026-11-01",
  valorTotal: "100.00",
  resultado: "conforme",
  motivosNaoApurado: [],
  simulado: false,
  pendenciasAbertas: 0,
  piorSeveridade: null,
};

const VERSAO_RR = {
  motor: "regime-regular" as const,
  versaoApp: "1.7.2",
  versaoDb: "V0073",
  dataVersaoDb: "2026-11-09",
};

function repositorioFalso() {
  const repositorio = {
    placar: vi.fn(async () => [linhaDoPlacar()]),
    versoesDoMotor: vi.fn(async () => [VERSAO_RR]),
    causas: vi.fn(async () => ({ total: 1, itens: [linhaDaCausa] })),
    pendenciasDaCausa: vi.fn(async () => ({ total: 0, itens: [] })),
    notas: vi.fn(async () => ({ total: 1, itens: [linhaDaNota] })),
    detalhe: vi.fn(async () => null),
    faltando: vi.fn(async () => ({ total: 0, itens: [] })),
    baixarCausa: vi.fn(async () => 2 as number | null),
    baixarPendencia: vi.fn(async () => 1 as number | null),
    ignorarFaltando: vi.fn(async () => 1 as number | null),
    lerSimples: vi.fn(async () => ({ cAtivSN: "01", aliquotas: [] }) as never),
    salvarSimples: vi.fn(async () => true),
    reanalisar: vi.fn(async () => 3 as number | null),
  } satisfies RepositorioDaAnalise;
  return repositorio;
}

let falsas: Falsas;
let repositorio: ReturnType<typeof repositorioFalso>;
beforeEach(() => {
  falsas = criarFalsas();
  repositorio = repositorioFalso();
  usarDependencias(falsas);
  usarDependenciasDaAnalise({ repositorio });
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaAnalise(null);
});

const comId = comParametros({ id: ID });
const nada = comParametros({});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (r: Response) => (await r.json()) as Record<string, any>;

describe("catálogo", () => {
  it("devolve pendências, motivos, atividades do Simples e a versão das regras", async () => {
    falsas.entrarComo("leitura");
    const r = await catalogo(requisicao("/api/v1/analise/catalogo"), nada);
    expect(r.status).toBe(200);
    const { dados } = await json(r);
    expect(dados.pendencias.length).toBeGreaterThan(10);
    expect(dados.atividadesSimples[0]).toEqual({ cAtivSN: "01", nome: expect.any(String) });
    expect(dados.versaoRegras).toBe("1.0.0");
  });
});

describe("placar e resumo", () => {
  it("resumo soma os clientes e dá a conformidade em pontos-base", async () => {
    repositorio.placar.mockResolvedValue([
      linhaDoPlacar(),
      linhaDoPlacar({ cliente_id: "x", conformes: 1, notas_conferidas: 1, com_problema: 0 }),
    ]);
    falsas.entrarComo("leitura");
    const r = await resumo(
      requisicao("/api/v1/analise/resumo?competencia=2026-11&responsavelId=eu"),
      nada,
    );
    const { dados } = await json(r);
    expect(dados.geral.notasConferidas).toBe(5);
    expect(dados.geral.conformidadeBp).toBe(8000);
    expect(dados.geral.valorEmJogo).toBe("246.90");
    expect(dados.geral.valorEmJogo2027).toBeNull();
    expect(repositorio.placar).toHaveBeenCalledWith({
      competencia: "2026-11-01",
      responsavelId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    });
  });

  it("resumo aguenta valor em jogo nulo, como o banco devolve sem nota de 2027", async () => {
    repositorio.placar.mockResolvedValue([
      linhaDoPlacar({ valor_em_jogo_2027_centavos: null }),
      linhaDoPlacar({ cliente_id: "x", valor_em_jogo_centavos: null }),
    ]);
    falsas.entrarComo("leitura");
    const r = await resumo(requisicao("/api/v1/analise/resumo?competencia=2026-11"), nada);
    expect(r.status).toBe(200);
    const { dados } = await json(r);
    expect(dados.geral.valorEmJogo).toBe("123.45");
    expect(dados.geral.valorEmJogo2027).toBeNull();
  });

  it("placar do cliente traz as versões do motor da competência", async () => {
    falsas.entrarComo("analista");
    const r = await placar(requisicao(`/api/v1/clientes/${ID}/placar?competencia=2026-11`), comId);
    expect((await json(r)).dados.versoesDoMotor).toEqual([VERSAO_RR]);
    expect(repositorio.versoesDoMotor).toHaveBeenCalledWith(ID, "2026-11-01");
  });

  it("placar de cliente que não existe para a pessoa é 404", async () => {
    repositorio.placar.mockResolvedValue([]);
    falsas.entrarComo("analista");
    const r = await placar(requisicao(`/api/v1/clientes/${ID}/placar`), comId);
    expect(r.status).toBe(404);
  });
});

describe("causas", () => {
  it("lista com a descrição em pt-BR e o valor em reais", async () => {
    falsas.entrarComo("leitura");
    const r = await causas(requisicao("/api/v1/causas?ordem=valor"), nada);
    const corpo = await json(r);
    expect(corpo.dados[0].valorEmJogo).toBe("2.00");
    expect(corpo.dados[0].exemplo.titulo).toEqual(expect.any(String));
    expect(corpo.paginacao.total).toBe(1);
    expect(repositorio.causas).toHaveBeenCalledWith(
      expect.objectContaining({ situacao: "aberta", ordem: "valor" }),
    );
  });

  it("rejeita parâmetro desconhecido na consulta", async () => {
    falsas.entrarComo("leitura");
    const r = await causas(requisicao("/api/v1/causas?escritorioId=x"), nada);
    expect(r.status).toBe(400);
  });
});

describe("baixa", () => {
  it("analista corrige e recebe quantas pendências mudaram", async () => {
    falsas.entrarComo("analista");
    const r = await corrigirCausa(
      requisicao(`/api/v1/causas/${ID}/corrigir`, { metodo: "POST", corpo: {} }),
      comId,
    );
    expect(r.status).toBe(200);
    expect((await json(r)).dados).toEqual({ alteradas: 2 });
    expect(repositorio.baixarCausa).toHaveBeenCalledWith("corrigir", ID, null);
  });

  it("leitura não ignora", async () => {
    falsas.entrarComo("leitura");
    const r = await ignorarCausa(
      requisicao(`/api/v1/causas/${ID}/ignorar`, {
        metodo: "POST",
        corpo: { motivo: "erro_do_conforma" },
      }),
      comId,
    );
    expect(r.status).toBe(403);
    expect(repositorio.baixarCausa).not.toHaveBeenCalled();
  });

  it("ignorar sem motivo é 400", async () => {
    falsas.entrarComo("dono");
    const r = await ignorarCausa(
      requisicao(`/api/v1/causas/${ID}/ignorar`, { metodo: "POST", corpo: {} }),
      comId,
    );
    expect(r.status).toBe(400);
  });

  it("causa de outro escritório (banco devolve null) é 404", async () => {
    repositorio.baixarCausa.mockResolvedValue(null);
    falsas.entrarComo("dono");
    const r = await corrigirCausa(
      requisicao(`/api/v1/causas/${ID}/corrigir`, { metodo: "POST", corpo: {} }),
      comId,
    );
    expect(r.status).toBe(404);
  });

  it("já baixada é 422 com o código do contrato", async () => {
    repositorio.baixarCausa.mockResolvedValue(0);
    falsas.entrarComo("dono");
    const r = await corrigirCausa(
      requisicao(`/api/v1/causas/${ID}/corrigir`, { metodo: "POST", corpo: {} }),
      comId,
    );
    expect(r.status).toBe(422);
    expect((await json(r)).erro.detalhes).toEqual([{ campo: "situacao", codigo: "JA_BAIXADA" }]);
  });

  it("conta suspensa barra a baixa antes de chegar ao banco", async () => {
    falsas.plano.situacao = "suspensa";
    falsas.entrarComo("dono");
    const r = await corrigirCausa(
      requisicao(`/api/v1/causas/${ID}/corrigir`, { metodo: "POST", corpo: {} }),
      comId,
    );
    expect(r.status).toBe(422);
    expect(repositorio.baixarCausa).not.toHaveBeenCalled();
  });
});

describe("notas", () => {
  it("a busca recebe a chave no corpo e devolve só a chave mascarada", async () => {
    falsas.entrarComo("analista");
    const r = await buscar(
      requisicao("/api/v1/notas/buscar", { metodo: "POST", corpo: { chave: CHAVE } }),
      nada,
    );
    const texto = await r.text();
    expect(r.status).toBe(200);
    expect(texto).not.toContain(CHAVE);
    expect(JSON.parse(texto).dados.chaveMascarada).toBe(`…${CHAVE.slice(-6)}`);
  });

  it("busca sem resultado devolve null", async () => {
    repositorio.notas.mockResolvedValue({ total: 0, itens: [] });
    falsas.entrarComo("leitura");
    const r = await buscar(
      requisicao("/api/v1/notas/buscar", { metodo: "POST", corpo: { chave: CHAVE } }),
      nada,
    );
    expect((await json(r)).dados).toBeNull();
  });

  it("chave com tamanho errado é 400", async () => {
    falsas.entrarComo("leitura");
    const r = await buscar(
      requisicao("/api/v1/notas/buscar", { metodo: "POST", corpo: { chave: "123" } }),
      nada,
    );
    expect(r.status).toBe(400);
  });

  it("análise de nota que não é do escritório é 404", async () => {
    falsas.entrarComo("dono");
    const r = await analiseDaNota(requisicao(`/api/v1/notas/${ID}/analise`), comId);
    expect(r.status).toBe(404);
  });

  it("nota ainda sem análise diz por que espera", async () => {
    repositorio.detalhe.mockResolvedValue({
      nota: {
        ...linhaDaNota,
        situacao: "lida",
        xmlDisponivel: true,
        totais: null,
        clienteSituacao: "ativo",
        contaSituacao: "ativa",
      },
      atual: null,
      analise: null,
      pendencias: [],
      historico: [],
    } as never);
    falsas.entrarComo("leitura");
    const r = await analiseDaNota(requisicao(`/api/v1/notas/${ID}/analise`), comId);
    const { dados } = await json(r);
    expect(dados.espera).toBe("na_fila");
    expect(dados.nota.resultado).toBe("sem_analise");
    expect(dados.nota.chaveMascarada).toBe(`…${CHAVE.slice(-6)}`);
    expect(JSON.stringify(dados)).not.toContain(CHAVE);
  });
});

describe("nota faltando, Simples e reanálise", () => {
  it("lista avisos", async () => {
    falsas.entrarComo("leitura");
    const r = await faltando(requisicao("/api/v1/analise/faltando"), nada);
    expect(r.status).toBe(200);
    expect(repositorio.faltando).toHaveBeenCalledWith(
      expect.objectContaining({ situacao: "aberta" }),
    );
  });

  it("ignorar aviso que não existe é 404", async () => {
    repositorio.ignorarFaltando.mockResolvedValue(null);
    falsas.entrarComo("analista");
    const r = await ignorarFaltando(
      requisicao(`/api/v1/analise/faltando/${ID}/ignorar`, {
        metodo: "POST",
        corpo: { motivo: "inutilizada" },
      }),
      comId,
    );
    expect(r.status).toBe(404);
  });

  it("Simples com atividade fora da lista é 400 e não grava", async () => {
    falsas.entrarComo("dono");
    const r = await salvarSimples(
      requisicao(`/api/v1/clientes/${ID}/simples`, {
        metodo: "PUT",
        corpo: { cAtivSN: "77", aliquotas: [] },
      }),
      comId,
    );
    expect(r.status).toBe(400);
    expect(repositorio.salvarSimples).not.toHaveBeenCalled();
  });

  it("Simples com competência repetida é 400", async () => {
    falsas.entrarComo("dono");
    const linha = { competencia: "2026-10", pIBS: "0.1", pCBS: "0.9" };
    const r = await salvarSimples(
      requisicao(`/api/v1/clientes/${ID}/simples`, {
        metodo: "PUT",
        corpo: { cAtivSN: "01", aliquotas: [linha, linha] },
      }),
      comId,
    );
    expect(r.status).toBe(400);
  });

  it("Simples válido grava e devolve o estado salvo", async () => {
    falsas.entrarComo("analista");
    const r = await salvarSimples(
      requisicao(`/api/v1/clientes/${ID}/simples`, {
        metodo: "PUT",
        corpo: { cAtivSN: "01", aliquotas: [] },
      }),
      comId,
    );
    expect(r.status).toBe(200);
    expect((await json(r)).dados).toEqual({ clienteId: ID, cAtivSN: "01", aliquotas: [] });
  });

  it("reanálise responde 202 com a quantidade enfileirada e leva o id da requisição", async () => {
    falsas.entrarComo("dono");
    const r = await reanalisar(
      requisicao("/api/v1/analise/reanalisar", {
        metodo: "POST",
        corpo: { tipo: "cliente", clienteId: ID, competencia: "2026-11" },
      }),
      nada,
    );
    expect(r.status).toBe(202);
    expect((await json(r)).dados).toEqual({ enfileiradas: 3 });
    expect(repositorio.reanalisar).toHaveBeenCalledWith(
      { clienteId: ID, competencia: "2026-11-01" },
      expect.any(String),
    );
  });

  it("leitura não pede reanálise", async () => {
    falsas.entrarComo("leitura");
    const r = await reanalisar(
      requisicao("/api/v1/analise/reanalisar", {
        metodo: "POST",
        corpo: { tipo: "nota", notaId: ID },
      }),
      nada,
    );
    expect(r.status).toBe(403);
  });
});
