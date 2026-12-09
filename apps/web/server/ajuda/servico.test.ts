import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usarDependenciasDaIa } from "@/server/ia/dependencias";
import { criarFalsasDaIa, type FalsasDaIa } from "@/server/ia/testes/falsas";
import type { Contexto } from "@/server/portas";
import { MANUAL } from "@/shared/manual/conteudo";
import { perguntarAoAssistente, usarLeitorDaTela, type LeitorDaTela } from "./servico";

const CTX: Contexto = {
  usuarioId: "7b7e3c1e-5f4a-4a8e-9c1d-2b3a4c5d6e01",
  escritorioId: "9a9a9a9a-0000-4000-8000-000000000001",
  papel: "analista",
};
const ID_NOTA = "33333333-3333-4333-8333-333333333301";

let ia: FalsasDaIa;
let leitor: ReturnType<typeof vi.fn<LeitorDaTela>>;

beforeEach(() => {
  ia = criarFalsasDaIa();
  usarDependenciasDaIa(ia);
  leitor = vi.fn<LeitorDaTela>(async () => ({
    fatos: [
      "Cliente: Padaria Exemplo Ltda",
      "Resultado: Com pendência",
      "Pendências abertas: 2",
      "CNPJ 11.222.333/0001-81",
    ],
    nomes: ["Padaria Exemplo Ltda"],
  }));
  usarLeitorDaTela(leitor);
});
afterEach(() => {
  usarDependenciasDaIa(null);
  usarLeitorDaTela(null);
});

const perguntar = (
  pergunta: string,
  extra: Partial<Parameters<typeof perguntarAoAssistente>[1]> = {},
) => perguntarAoAssistente(CTX, { tela: "nota", recursoId: ID_NOTA, pergunta, ...extra });

describe("assistente com a IA", () => {
  it("manda a tela reduzida e devolve a explicação com os valores de volta", async () => {
    ia.explicar(
      "A nota de {nome_1} tem {numero_1} pendências abertas. Abra cada uma para ver o que fazer.",
    );
    const r = await perguntar("Por que esta nota tem pendência?");

    expect(r).toEqual({
      resposta:
        "A nota de Padaria Exemplo Ltda tem 2 pendências abertas. Abra cada uma para ver o que fazer.",
      origem: "ia",
      motivo: null,
      perguntaPronta: null,
    });
    expect(leitor).toHaveBeenCalledWith(
      CTX,
      expect.objectContaining({ tela: "nota", recursoId: ID_NOTA }),
    );
    const pedido = ia.estado.explicacoesPedidas[0]!;
    expect(pedido.tela).toBe("nota");
    expect(pedido.fatos).toEqual([
      "Cliente: {nome_1}",
      "Resultado: Com pendência",
      "Pendências abertas: {numero_1}",
      "CNPJ [dado removido]",
    ]);
    expect(pedido.pergunta).toBe("Por que esta nota tem pendência?");
    expect(pedido.manual).toContain(MANUAL.nota.paraQueServe);
    expect(JSON.stringify(pedido)).not.toMatch(/Padaria|11\.222/);
    expect(ia.estado.textosReservados).toBe(1);
    expect(ia.estado.tokens).toEqual({ entrada: 900, saida: 60 });
  });

  it("a pergunta também passa pela redução: e-mail sai e nome conhecido vira marcador", async () => {
    ia.estado.nomes = ["Marina Alves"];
    await perguntar("A Marina Alves (marina@exemplo.test) pode ignorar?");
    expect(ia.estado.explicacoesPedidas[0]!.pergunta).toBe(
      "A {nome_2} ([dado removido]) pode ignorar?",
    );
  });

  it("o log diz a tela, a origem e o consumo, mas nunca a pergunta", async () => {
    await perguntar("Pergunta com um segredo XYZ123?");
    const linha = ia.estado.linhasDeLog.join("\n");
    expect(linha).toContain('"evento":"ajuda_resposta"');
    expect(linha).toContain('"tela":"nota"');
    expect(linha).not.toContain("XYZ123");
  });

  it("passos numerados viram lista com hífen e não esbarram na guarda de números", async () => {
    ia.explicar("Para resolver:\n1. Abra a pendência.\n2. Avise o cliente.");
    const r = await perguntar("Como resolvo?");
    expect(r.origem).toBe("ia");
    expect(r.resposta).toBe("Para resolver:\n- Abra a pendência.\n- Avise o cliente.");
  });
});

describe("assistente cai no manual", () => {
  it("sem chave da IA, responde com a pergunta pronta mais parecida, sem ler a tela", async () => {
    usarDependenciasDaIa({ ...ia, explicador: null });
    const pronta = MANUAL.nota.perguntas[0]!;
    const r = await perguntar(pronta.pergunta);
    expect(r).toEqual({
      resposta: pronta.resposta,
      origem: "manual",
      motivo: "sem_chave",
      perguntaPronta: pronta.pergunta,
    });
    expect(leitor).not.toHaveBeenCalled();
    expect(ia.estado.textosReservados).toBe(0);
  });

  it("com a IA desligada pelo dono, nada da tela vai para fora", async () => {
    ia.estado.config = { ligada: false, tom: "proximo" };
    const r = await perguntar("O que é CBS?");
    expect(r.origem).toBe("manual");
    expect(r.motivo).toBe("desligada");
    expect(r.perguntaPronta?.toLowerCase()).toContain("cbs");
    expect(ia.explicadorFalso.explicar).not.toHaveBeenCalled();
  });

  it("sem pergunta parecida, explica para que serve a tela e os passos", async () => {
    usarDependenciasDaIa({ ...ia, explicador: null });
    const r = await perguntar("previsão do tempo amanhã");
    expect(r.perguntaPronta).toBeNull();
    expect(r.resposta).toContain(MANUAL.nota.paraQueServe);
    expect(r.resposta).toContain(MANUAL.nota.comoUsar[0]!);
  });

  it("limite por minuto e teto do mês não chamam a IA", async () => {
    ia.estado.limiteEsgotado = true;
    expect((await perguntar("O que é CBS?")).motivo).toBe("limite_por_minuto");
    ia.estado.limiteEsgotado = false;
    ia.estado.textosReservados = 2000;
    expect((await perguntar("O que é CBS?")).motivo).toBe("teto_mensal");
    expect(ia.explicadorFalso.explicar).not.toHaveBeenCalled();
  });

  it("IA fora do ar ou lenta vira manual", async () => {
    ia.explicadorFalso.explicar.mockRejectedValueOnce(new Error("503"));
    expect((await perguntar("O que é CBS?")).motivo).toBe("ia_indisponivel");
    ia.explicadorFalso.explicar.mockImplementationOnce(() => new Promise(() => {}));
    expect((await perguntar("O que é CBS?")).motivo).toBe("tempo_esgotado");
  });

  it("resposta que inventa número ou escreve nome por extenso é recusada", async () => {
    ia.explicar("Faltam 37 notas.");
    expect((await perguntar("O que é CBS?")).motivo).toBe("resposta_recusada:numero_desconhecido");
    ia.explicar("A Padaria Exemplo Ltda precisa corrigir.");
    expect((await perguntar("O que é CBS?")).motivo).toBe("resposta_recusada:nome_conhecido");
  });

  it("se a tela não puder ser lida, a IA explica só com o manual", async () => {
    leitor.mockRejectedValueOnce(new Error("banco fora do ar"));
    const r = await perguntar("Para que serve esta tela?");
    expect(r.origem).toBe("ia");
    expect(ia.estado.explicacoesPedidas[0]!.fatos).toEqual([]);
  });

  it("falha do nosso lado nunca vira erro para a pessoa", async () => {
    ia.estado.contaForaDoAr = true;
    const r = await perguntar("O que é CBS?");
    expect(r.origem).toBe("manual");
    expect(r.motivo).toBe("erro_interno");
  });
});
