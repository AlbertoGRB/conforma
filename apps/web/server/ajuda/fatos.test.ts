import { describe, expect, it } from "vitest";
import type { AnaliseDaNota } from "@/shared/contratos/v1-analise";
import { clienteExemplo } from "@/shared/testes/exemplos";
import {
  causaExemplo,
  ID_CLIENTE_A,
  notaAnalisadaExemplo,
  pendenciaExemplo,
  placarExemplo,
  placarVazio,
  resumoDoClienteExemplo,
} from "@/shared/testes/exemplos-analise";
import { fatosDaNota, fatosDasPendencias, fatosDoCliente, fatosDoPainel } from "./fatos";

function analise(substituir: Partial<AnaliseDaNota> = {}): AnaliseDaNota {
  return {
    nota: { ...notaAnalisadaExemplo(), xmlDisponivel: true, situacao: "lida" },
    espera: null,
    analise: null,
    itens: [],
    totais: {
      declarado: { vBC: null, vIBS: null, vCBS: null },
      motor: null,
    },
    pendencias: [pendenciaExemplo()],
    naoApurado: [],
    historico: [],
    ...substituir,
  };
}

describe("fatos do painel", () => {
  it("resume o placar da carteira em linhas simples, com valor em reais e conformidade", () => {
    const { fatos, nomes } = fatosDoPainel({
      competencia: "2026-11",
      geral: placarExemplo(),
    });
    expect(fatos).toContain("Competência: 11/2026");
    expect(fatos).toContain("Notas conferidas: 120 (conformes: 100, com problema: 20)");
    expect(fatos).toContain("Conformidade: 83,3%");
    expect(fatos).toContain("Pendências abertas: 20 (Bloqueia: 3, Corrigir: 10, Revisar: 7)");
    expect(fatos).toContain("Valor em jogo: R$ 1.234,56");
    expect(nomes).toEqual([]);
  });

  it("sem nota conferida, diz isso em vez de mostrar 0%", () => {
    const { fatos } = fatosDoPainel({ competencia: "2026-11", geral: placarVazio() });
    expect(fatos).toContain("Conformidade: sem nota conferida no período");
    expect(fatos.join(" ")).not.toContain("2027");
  });
});

describe("fatos do cliente", () => {
  it("leva nome, regime e enquadramento, sem o CNPJ, e devolve os nomes para virarem marcador", () => {
    const { fatos, nomes } = fatosDoCliente(
      clienteExemplo,
      resumoDoClienteExemplo(ID_CLIENTE_A, clienteExemplo.razaoSocial, placarExemplo()),
    );
    expect(fatos).toContain("Cliente: Distribuidora Ponte Alta Ltda (nome fantasia Ponte Alta)");
    expect(fatos).toContain("Regime: Lucro real ou presumido");
    expect(fatos).toContain("Enquadramento: Lucro Presumido");
    expect(fatos).toContain("Responsável no escritório: Rafael Costa");
    expect(fatos).toContain("Notas conferidas: 120 (conformes: 100, com problema: 20)");
    expect(fatos.join(" ")).not.toContain(clienteExemplo.cnpj);
    expect(nomes).toEqual(["Distribuidora Ponte Alta Ltda", "Ponte Alta", "Rafael Costa"]);
  });

  it("sem enquadramento e sem placar, diz que não foi informado", () => {
    const { fatos } = fatosDoCliente(
      { ...clienteExemplo, regime: null, enquadramento: null, responsavel: null },
      null,
    );
    expect(fatos).toContain("Regime: não informado");
    expect(fatos).toContain("Enquadramento: não informado");
    expect(fatos).toContain("Ainda não há notas conferidas deste cliente no período.");
  });
});

describe("fatos da nota", () => {
  it("lista a nota, o resultado e cada pendência aberta com o texto do catálogo", () => {
    const { fatos, nomes } = fatosDaNota(analise());
    expect(fatos).toContain("Nota: NF-e número 18204, série 1, emitida em 05/11/2026");
    expect(fatos).toContain("Cliente: Distribuidora Ponte Alta Ltda");
    expect(fatos).toContain("Resultado: Com pendência");
    expect(fatos).toContain(
      "Pendência Corrigir no item 1, campo vIBS: CST incompatível com o regime. O que está errado: A nota usa um CST que o regime do emitente não permite. Impacto: A nota pode ser rejeitada. O que fazer: Peça a correção do CST ao emitente.",
    );
    expect(fatos.join(" ")).not.toContain("******123456");
    expect(nomes).toEqual(["Distribuidora Ponte Alta Ltda"]);
  });

  it("pendência já resolvida não entra; o que não foi apurado entra com o motivo", () => {
    const { fatos } = fatosDaNota(
      analise({
        nota: {
          ...notaAnalisadaExemplo({ resultado: "nao_apurado", simulado: true }),
          xmlDisponivel: true,
          situacao: "lida",
        },
        pendencias: [pendenciaExemplo({ situacao: "corrigida" })],
        naoApurado: [
          {
            item: null,
            motivo: "consulta_do_motor_falhou",
            codigoDoMotor: null,
            descricao: "O motor oficial não respondeu.",
          },
        ],
      }),
    );
    expect(fatos.join(" ")).not.toContain("CST incompatível");
    expect(fatos).toContain("Resultado: Não apurado (para conferir à mão)");
    expect(fatos).toContain(
      "A análise usou a alíquota de referência de 2027 (resultado simulado).",
    );
    expect(fatos).toContain("Não apurado na nota inteira: O motor oficial não respondeu.");
  });

  it("nota esperando análise diz por quê", () => {
    const { fatos } = fatosDaNota(analise({ espera: "cliente_pausado", pendencias: [] }));
    expect(fatos).toContain("Análise: esperando, porque o cliente está pausado");
  });
});

describe("fatos das pendências", () => {
  it("leva o total e as causas da lista, com o nome do cliente para virar marcador", () => {
    const { fatos, nomes } = fatosDasPendencias([causaExemplo()], 1);
    expect(fatos).toEqual([
      "Causas abertas: 1",
      "Causa Corrigir do cliente Distribuidora Ponte Alta Ltda: CST incompatível com o regime. 6 notas abertas, valor em jogo R$ 480,00.",
    ]);
    expect(nomes).toEqual(["Distribuidora Ponte Alta Ltda"]);
  });

  it("mostra no máximo 10 causas e avisa quantas ficaram de fora", () => {
    const causas = Array.from({ length: 12 }, () => causaExemplo());
    const { fatos } = fatosDasPendencias(causas, 40);
    expect(fatos.filter((f) => f.startsWith("Causa "))).toHaveLength(10);
    expect(fatos.at(-1)).toBe("Outras 30 causas não aparecem aqui.");
  });
});
