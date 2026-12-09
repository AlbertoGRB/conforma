import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ErroDeRota } from "../erros";
import { usarDependencias } from "../dependencias";
import { usarDependenciasDaIa } from "../ia/dependencias";
import { criarFalsasDaIa } from "../ia/testes/falsas";
import { criarFalsas, type Falsas } from "../testes/falsas";
import { usarDependenciasDoRelatorio } from "./dependencias";
import { apagarRelatorio, criarRelatorio, editarRecado, gerarRelatorio, urlDoPdf } from "./servico";
import { criarFalsasDoRelatorio, placarFalso, type FalsasDoRelatorio } from "./testes/falsas";

const CLIENTE = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ESCRITORIO = "11111111-1111-4111-8111-111111111111";
const ctx = { usuarioId: "u", escritorioId: ESCRITORIO, papel: "dono" as const };
const entrada = {
  clienteId: CLIENTE,
  competencia: "2026-10",
  linguagem: "dono" as const,
  secoes: ["resumo", "valor_em_jogo", "pendencias"] as (
    "resumo" | "valor_em_jogo" | "pendencias"
  )[],
};

let base: Falsas;
let r: FalsasDoRelatorio;
beforeEach(() => {
  base = criarFalsas();
  base.entrarComo("dono", ESCRITORIO);
  base.dados.clientes.push({
    id: CLIENTE,
    escritorioId: ESCRITORIO,
    cnpj: "12345678000190",
    razaoSocial: "Padaria Fictícia Ltda",
    nomeFantasia: null,
    regime: "simples",
    enquadramento: "simples",
    uf: null,
    municipioIbge: null,
    situacaoCadastral: null,
    situacao: "ativo",
    responsavelId: null,
    origem: "manual",
    criadoEm: "2026-01-01T00:00:00Z",
    atualizadoEm: "2026-01-01T00:00:00Z",
  });
  r = criarFalsasDoRelatorio();
  usarDependencias(base);
  usarDependenciasDoRelatorio(r);
  const ia = criarFalsasDaIa();
  ia.estado.config = { ligada: false, tom: "proximo" };
  usarDependenciasDaIa(ia);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDoRelatorio(null);
  usarDependenciasDaIa(null);
});

const codigoDaRegra = (e: unknown) =>
  e instanceof ErroDeRota ? e.detalhes?.[0]?.codigo : undefined;

describe("criar rascunho", () => {
  it("grava o retrato com os números da 004 e o texto de reserva quando a IA está desligada", async () => {
    const { relatorio, criado } = await criarRelatorio(ctx, entrada);
    expect(criado).toBe(true);
    expect(relatorio.dados.placar.conformidadeBp).toBe(9000);
    expect(relatorio.dados.causas[0]?.codigo).toBe("base_diferente");
    expect(relatorio.recadoOrigem).toBe("reserva");
    expect(relatorio.recado).toContain("outubro de 2026");
  });

  it("devolve o rascunho que já existe sem ler a 004 de novo", async () => {
    await criarRelatorio(ctx, entrada);
    const leituras = r.fonteLeituras.mock.calls.length;
    const segundo = await criarRelatorio(ctx, entrada);
    expect(segundo.criado).toBe(false);
    expect(r.fonteLeituras.mock.calls.length).toBe(leituras);
    expect(r.estado.relatorios).toHaveLength(1);
  });

  it("recusa sem nota conferida, com análise em andamento e competência futura", async () => {
    r.estado.placar = placarFalso({ conformidadeBp: null });
    await expect(criarRelatorio(ctx, entrada)).rejects.toSatisfy(
      (e) => codigoDaRegra(e) === "SEM_NOTAS_CONFERIDAS",
    );
    r.estado.placar = placarFalso({ semAnalise: 4 });
    await expect(criarRelatorio(ctx, entrada)).rejects.toSatisfy(
      (e) => codigoDaRegra(e) === "ANALISE_EM_ANDAMENTO",
    );
    await expect(criarRelatorio(ctx, { ...entrada, competencia: "2026-12" })).rejects.toSatisfy(
      (e) => codigoDaRegra(e) === "COMPETENCIA_FUTURA",
    );
    expect(r.estado.relatorios).toHaveLength(0);
  });

  it("recusa cliente pausado e devolve 404 para cliente de outro escritório", async () => {
    base.dados.clientes[0]!.situacao = "pausado";
    await expect(criarRelatorio(ctx, entrada)).rejects.toSatisfy(
      (e) => codigoDaRegra(e) === "CLIENTE_INATIVO",
    );
    await expect(
      criarRelatorio({ ...ctx, escritorioId: "22222222-2222-4222-8222-222222222222" }, entrada),
    ).rejects.toMatchObject({
      codigo: "NAO_ENCONTRADO",
    });
  });

  it("falha em vez de dizer 'nenhuma pendência' quando há abertas e a lista veio vazia", async () => {
    r.estado.causas = [];
    await expect(criarRelatorio(ctx, entrada)).rejects.toThrow("causas_inconsistentes");
  });
});

describe("editar, gerar, baixar e apagar", () => {
  it("recusa recado com CPF e grava o limpo como editado", async () => {
    const { relatorio } = await criarRelatorio(ctx, entrada);
    await expect(editarRecado(relatorio.id, "CPF 123.456.789-09")).rejects.toSatisfy(
      (e) => codigoDaRegra(e) === "RECADO_COM_DADO_PESSOAL",
    );
    expect((await editarRecado(relatorio.id, "Bom mês.")).recadoOrigem).toBe("editado");
  });

  it("gerar devolve o estado e repetir não muda nada; rascunho vencido vira regra de negócio", async () => {
    const { relatorio } = await criarRelatorio(ctx, entrada);
    expect((await gerarRelatorio(relatorio.id)).situacao).toBe("na_fila");
    expect((await gerarRelatorio(relatorio.id)).situacao).toBe("na_fila");
    r.estado.recusaAoPedir = "rascunho_vencido";
    await expect(gerarRelatorio(relatorio.id)).rejects.toSatisfy(
      (e) => codigoDaRegra(e) === "RASCUNHO_VENCIDO",
    );
    r.estado.recusaAoPedir = "conta_suspensa";
    await expect(gerarRelatorio(relatorio.id)).rejects.toSatisfy(
      (e) => codigoDaRegra(e) === "CONTA_SUSPENSA",
    );
  });

  it("a trilha vem antes da URL assinada e o nome do arquivo leva CNPJ e competência", async () => {
    const { relatorio } = await criarRelatorio(ctx, entrada);
    r.estado.relatorios[0]!.linha.situacao = "pronto";
    const url = await urlDoPdf(relatorio.id);
    expect(r.estado.ordem).toEqual(["trilha", "assinatura"]);
    expect(url.nomeDoArquivo).toBe("relatorio-12345678000190-2026-10.pdf");
  });

  it("relatório inexistente é 404 e apagar rascunho funciona", async () => {
    await expect(urlDoPdf("00000000-0000-4000-8000-0000000000ff")).rejects.toMatchObject({
      codigo: "NAO_ENCONTRADO",
    });
    const { relatorio } = await criarRelatorio(ctx, entrada);
    expect(await apagarRelatorio(relatorio.id)).toEqual({ apagado: true });
  });
});
