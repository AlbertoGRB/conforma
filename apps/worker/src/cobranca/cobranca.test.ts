import type { MensagemNova } from "@conforma/dominio/mensagem";
import { describe, expect, it, vi } from "vitest";
import {
  ErroDoAsaas,
  type AssinaturaDoAsaas,
  type PagamentoDoAsaas,
  type PortaAsaas,
} from "../../../web/adapters/asaas/cliente.ts";
import { ErroTemporario, processarUmaVez, type MensagemDaFila, type PortaFila } from "../fila.ts";
import { montar } from "./index.ts";
import { criarAvisador } from "./avisos.ts";
import type {
  AssinaturaDaConta,
  CobrancaParaGravar,
  EventoGravado,
  RepositorioDeCobranca,
} from "./portas.ts";
import { criarServicoDeCobranca } from "./servico.ts";

const ESCRITORIO = "11111111-1111-4111-8111-111111111111";
const DONO = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OUTRO_DONO = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const hoje = (iso: string, hora = "15:00:00.000Z") => new Date(`${iso}T${hora}`);

const PAGAMENTO: PagamentoDoAsaas = {
  id: "pay_1",
  clienteId: "cus_1",
  assinaturaId: "sub_1",
  valorCentavos: 29790,
  vencimento: "2026-12-08",
  situacao: "paga",
  forma: "PIX",
  linkFatura: "https://sandbox.asaas.com/i/1",
  pagaEm: "2026-12-07",
};
const ASSINATURA_DO_ASAAS: AssinaturaDoAsaas = {
  id: "sub_1",
  clienteId: "cus_1",
  ativa: true,
  valorCentavos: 29790,
  proximoVencimento: "2027-01-08",
};

const conta = (extra: Partial<AssinaturaDaConta> = {}): AssinaturaDaConta => ({
  escritorioId: ESCRITORIO,
  plano: "escritorio",
  situacao: "teste",
  testeAte: hoje("2026-12-08", "12:00:00.000Z"),
  planoProximo: null,
  asaasClienteId: "cus_1",
  asaasAssinaturaId: "sub_1",
  proximoVencimento: null,
  canceladaEm: null,
  apagarEm: null,
  ...extra,
});

function montarMundo(
  opcoes: {
    agora?: Date;
    contas?: AssinaturaDaConta[];
    eventos?: EventoGravado[];
    exclusivos?: string[];
    falhaNosUsuarios?: boolean;
    instancia?: string | null;
    falhaNaEvolution?: boolean;
  } = {},
) {
  const contas = new Map(
    (opcoes.contas ?? [conta()]).map((c) => [c.escritorioId + c.asaasAssinaturaId, c]),
  );
  const eventos = new Map((opcoes.eventos ?? []).map((e) => [e.id, e]));
  const cobrancas: ({ escritorioId: string } & CobrancaParaGravar)[] = [];
  const vencimentosAbertos = new Map<string, string[]>();
  const apagados: string[] = [];
  const ordem: string[] = [];
  const usuariosApagados: string[] = [];
  const erros = new Map<string, string | null>();
  const mensagens: MensagemNova[] = [];
  const logs: string[] = [];

  const todas = () => [...contas.values()];
  const repositorio: RepositorioDeCobranca = {
    evento: async (id) => eventos.get(id) ?? null,
    marcarEventoProcessado: async (id, quando, erro) => {
      eventos.set(id, { ...eventos.get(id)!, processadoEm: quando });
      erros.set(id, erro);
    },
    assinaturaPorAsaas: async (id) => todas().find((c) => c.asaasAssinaturaId === id) ?? null,
    guardarCobranca: async (escritorioId, c) => {
      cobrancas.push({ escritorioId, ...c });
      if (c.situacao === "pendente" || c.situacao === "vencida") {
        vencimentosAbertos.set(escritorioId, [
          ...(vencimentosAbertos.get(escritorioId) ?? []),
          c.vencimento,
        ]);
      }
    },
    vencimentosEmAberto: async (escritorioId) => vencimentosAbertos.get(escritorioId) ?? [],
    guardarConta: async (escritorioId, campos) => {
      for (const c of todas()) if (c.escritorioId === escritorioId) Object.assign(c, campos);
    },
    contasEmDia: async () => todas().filter((c) => c.situacao !== "cancelada"),
    contasCanceladas: async () => todas().filter((c) => c.situacao === "cancelada"),
    donos: async () => [DONO, OUTRO_DONO],
    instanciaDoWhatsapp: async () => opcoes.instancia ?? null,
    apagarSegredoDoWhatsapp: async (id) => void ordem.push(`segredo:${id}`),
    apagarArquivos: async (id) => void ordem.push(`arquivos:${id}`),
    usuariosSoDesteEscritorio: async () => opcoes.exclusivos ?? [DONO],
    apagarUsuarios: async (ids) => {
      if (opcoes.falhaNosUsuarios) throw new Error("falhou");
      ordem.push("usuarios");
      usuariosApagados.push(...ids);
    },
    apagarEscritorio: async (id) => {
      ordem.push(`escritorio:${id}`);
      apagados.push(id);
    },
  };

  const asaas = {
    buscarCobranca: vi.fn(async () => PAGAMENTO),
    buscarAssinatura: vi.fn(async () => ASSINATURA_DO_ASAAS),
    criarCliente: vi.fn(),
    criarAssinatura: vi.fn(),
    mudarValorDaAssinatura: vi.fn(),
    cancelarAssinatura: vi.fn(),
    primeiraCobrancaDaAssinatura: vi.fn(),
  } satisfies PortaAsaas;

  const evolution = {
    desconectar: vi.fn(async (instancia: string) => {
      if (opcoes.falhaNaEvolution) throw new Error("evolution fora");
      ordem.push(`evolution:${instancia}`);
    }),
  };
  const mensageiro = {
    enfileirar: vi.fn(async (m: MensagemNova) => {
      mensagens.push(m);
      return { mensagemId: `m${mensagens.length}` };
    }),
  };
  const log = (evento: string, campos?: Record<string, unknown>) =>
    void logs.push(JSON.stringify({ evento, ...campos }));
  const agora = opcoes.agora ?? hoje("2026-12-07");
  const servico = criarServicoDeCobranca({
    repositorio,
    asaas: () => asaas,
    evolution: () => evolution,
    avisar: criarAvisador({ repositorio, mensageiro, log }),
    agora: () => agora,
    log,
  });
  return {
    servico,
    asaas,
    evolution,
    mensageiro,
    mensagens,
    cobrancas,
    apagados,
    ordem,
    usuariosApagados,
    erros,
    eventos,
    logs,
    vencimentosAbertos,
    conta: (i = 0) => todas()[i]!,
  };
}

const evento = (extra: Partial<EventoGravado> = {}): EventoGravado => ({
  id: "evt_1",
  tipo: "PAYMENT_RECEIVED",
  objetoId: "pay_1",
  processadoEm: null,
  ...extra,
});

describe("evento de pagamento", () => {
  it("pagamento confirmado pela API: a conta em teste vira ativa, a cobrança é gravada e o evento fica processado", async () => {
    const m = montarMundo({ eventos: [evento()] });
    await m.servico.processarEvento("evt_1");
    expect(m.asaas.buscarCobranca).toHaveBeenCalledWith("pay_1");
    expect(m.conta()).toMatchObject({ situacao: "ativa", proximoVencimento: "2027-01-08" });
    expect(m.cobrancas).toEqual([
      expect.objectContaining({
        escritorioId: ESCRITORIO,
        asaasId: "pay_1",
        situacao: "paga",
        forma: "PIX",
        pagaEm: "2026-12-07",
      }),
    ]);
    expect(m.eventos.get("evt_1")?.processadoEm).toEqual(hoje("2026-12-07"));
    expect(m.erros.get("evt_1")).toBeNull();
  });

  it("webhook diz pago, a API diz pendente: a conta não é liberada", async () => {
    const m = montarMundo({
      eventos: [evento()],
      contas: [conta({ situacao: "suspensa" })],
    });
    m.asaas.buscarCobranca.mockResolvedValue({ ...PAGAMENTO, situacao: "pendente", pagaEm: null });
    await m.servico.processarEvento("evt_1");
    expect(m.conta().situacao).toBe("suspensa");
    expect(m.cobrancas[0]).toMatchObject({ situacao: "pendente", pagaEm: null });
    expect(m.asaas.buscarAssinatura).not.toHaveBeenCalled();
    expect(m.eventos.get("evt_1")?.processadoEm).not.toBeNull();
  });

  it("o mesmo evento duas vezes muda a conta uma vez só", async () => {
    const m = montarMundo({ eventos: [evento()] });
    await m.servico.processarEvento("evt_1");
    await m.servico.processarEvento("evt_1");
    expect(m.asaas.buscarCobranca).toHaveBeenCalledTimes(1);
    expect(m.cobrancas).toHaveLength(1);
  });

  it("evento de assinatura que não é nossa: processado com o código do motivo, nada muda", async () => {
    const m = montarMundo({ eventos: [evento()] });
    m.asaas.buscarCobranca.mockResolvedValue({ ...PAGAMENTO, assinaturaId: "sub_de_outro" });
    await m.servico.processarEvento("evt_1");
    expect(m.erros.get("evt_1")).toBe("assinatura_desconhecida");
    expect(m.cobrancas).toHaveLength(0);
    expect(m.conta().situacao).toBe("teste");
  });

  it("cobrança de outro cliente do Asaas na mesma assinatura também é ignorada", async () => {
    const m = montarMundo({ eventos: [evento()] });
    m.asaas.buscarCobranca.mockResolvedValue({ ...PAGAMENTO, clienteId: "cus_de_outro" });
    await m.servico.processarEvento("evt_1");
    expect(m.erros.get("evt_1")).toBe("assinatura_desconhecida");
    expect(m.conta().situacao).toBe("teste");
  });

  it("cobrança avulsa, sem assinatura, é ignorada", async () => {
    const m = montarMundo({ eventos: [evento()] });
    m.asaas.buscarCobranca.mockResolvedValue({ ...PAGAMENTO, assinaturaId: null });
    await m.servico.processarEvento("evt_1");
    expect(m.erros.get("evt_1")).toBe("assinatura_desconhecida");
  });

  it("evento de assinatura desconhecida (SUBSCRIPTION_*) não toca em nada nem chama o Asaas", async () => {
    const m = montarMundo({
      eventos: [evento({ tipo: "SUBSCRIPTION_DELETED", objetoId: "sub_desconhecida" })],
    });
    await m.servico.processarEvento("evt_1");
    expect(m.erros.get("evt_1")).toBe("assinatura_desconhecida");
    expect(m.asaas.buscarCobranca).not.toHaveBeenCalled();
  });

  it("evento de assinatura nossa só é registrado: a situação vem dos pagamentos", async () => {
    const m = montarMundo({
      eventos: [evento({ tipo: "SUBSCRIPTION_UPDATED", objetoId: "sub_1" })],
    });
    await m.servico.processarEvento("evt_1");
    expect(m.erros.get("evt_1")).toBeNull();
    expect(m.conta().situacao).toBe("teste");
  });

  it("Asaas fora do ar: erro temporário, o evento fica para a próxima tentativa", async () => {
    const m = montarMundo({ eventos: [evento()] });
    m.asaas.buscarCobranca.mockRejectedValue(
      new ErroDoAsaas("O Asaas não respondeu a tempo.", null, true),
    );
    await expect(m.servico.processarEvento("evt_1")).rejects.toBeInstanceOf(ErroTemporario);
    expect(m.eventos.get("evt_1")?.processadoEm).toBeNull();
    expect(m.conta().situacao).toBe("teste");
  });

  it("cobrança que o Asaas não conhece (404): evento encerrado com o motivo", async () => {
    const m = montarMundo({ eventos: [evento()] });
    m.asaas.buscarCobranca.mockRejectedValue(new ErroDoAsaas("recusou", 404, false));
    await m.servico.processarEvento("evt_1");
    expect(m.erros.get("evt_1")).toBe("cobranca_inexistente");
  });

  it("Asaas recusa a chave (401): grava o motivo e o erro vai para o arquivo", async () => {
    const m = montarMundo({ eventos: [evento()] });
    m.asaas.buscarCobranca.mockRejectedValue(new ErroDoAsaas("recusou", 401, false));
    await expect(m.servico.processarEvento("evt_1")).rejects.toBeInstanceOf(ErroDoAsaas);
    expect(m.erros.get("evt_1")).toBe("asaas_recusou");
  });

  it("evento que não existe mais vai para o arquivo", async () => {
    const m = montarMundo();
    await expect(m.servico.processarEvento("evt_fantasma")).rejects.toThrow();
  });

  it("pagamento libera a conta suspensa por atraso", async () => {
    const m = montarMundo({ eventos: [evento()], contas: [conta({ situacao: "suspensa" })] });
    await m.servico.processarEvento("evt_1");
    expect(m.conta().situacao).toBe("ativa");
  });

  it("pagar uma fatura com outra vencida há mais de 7 dias não libera a conta", async () => {
    const m = montarMundo({ eventos: [evento()], contas: [conta({ situacao: "suspensa" })] });
    m.vencimentosAbertos.set(ESCRITORIO, ["2026-11-20"]);
    await m.servico.processarEvento("evt_1");
    expect(m.conta().situacao).toBe("suspensa");
  });

  it("conta cancelada não volta com pagamento atrasado", async () => {
    const m = montarMundo({
      eventos: [evento()],
      contas: [conta({ situacao: "cancelada", canceladaEm: hoje("2026-12-01") })],
    });
    await m.servico.processarEvento("evt_1");
    expect(m.conta().situacao).toBe("cancelada");
  });

  it("fatura vencida registrada: a conta ativa continua ativa até passar a tolerância", async () => {
    const m = montarMundo({
      eventos: [evento({ tipo: "PAYMENT_OVERDUE" })],
      contas: [conta({ situacao: "ativa" })],
      agora: hoje("2026-12-10"),
    });
    m.asaas.buscarCobranca.mockResolvedValue({ ...PAGAMENTO, situacao: "vencida", pagaEm: null });
    await m.servico.processarEvento("evt_1");
    expect(m.conta().situacao).toBe("atrasada");
    expect(m.mensagens).toHaveLength(0);
  });

  it("a descida agendada entra quando o Asaas gera a fatura do ciclo seguinte", async () => {
    const m = montarMundo({
      eventos: [evento({ tipo: "PAYMENT_CREATED" })],
      contas: [conta({ situacao: "ativa", planoProximo: "essencial" })],
    });
    m.asaas.buscarCobranca.mockResolvedValue({ ...PAGAMENTO, situacao: "pendente", pagaEm: null });
    await m.servico.processarEvento("evt_1");
    expect(m.conta()).toMatchObject({ plano: "essencial", planoProximo: null });
  });

  it("pagamento recebido não troca o plano agendado", async () => {
    const m = montarMundo({
      eventos: [evento()],
      contas: [conta({ situacao: "ativa", planoProximo: "essencial" })],
    });
    await m.servico.processarEvento("evt_1");
    expect(m.conta()).toMatchObject({ plano: "escritorio", planoProximo: "essencial" });
  });

  it("sem a próxima data a conta é liberada do mesmo jeito", async () => {
    const m = montarMundo({ eventos: [evento()] });
    m.asaas.buscarAssinatura.mockRejectedValue(new ErroDoAsaas("recusou", 400, false));
    await m.servico.processarEvento("evt_1");
    expect(m.conta().situacao).toBe("ativa");
    expect(m.conta().proximoVencimento).toBeNull();
  });

  it("o log nunca leva o link da fatura nem valores", async () => {
    const m = montarMundo({ eventos: [evento()], contas: [conta({ situacao: "suspensa" })] });
    await m.servico.processarEvento("evt_1");
    expect(m.logs.join("")).not.toMatch(/sandbox\.asaas|29790|cus_|sub_|pay_/);
  });
});

describe("rotina recalcular_situacoes", () => {
  it("D-3 do teste avisa os donos por e-mail, uma mensagem por dono", async () => {
    const m = montarMundo({ agora: hoje("2026-12-05", "06:00:00.000Z") });
    await m.servico.recalcularSituacoes();
    expect(m.mensagens).toHaveLength(2);
    expect(m.mensagens[0]).toMatchObject({
      escritorioId: ESCRITORIO,
      tipo: "alerta",
      destino: { membroUsuarioId: DONO },
      preferencia: "email",
      assunto: "Seu teste do Conforma termina em 3 dias",
      chaveDeduplicacao: "cobranca:teste_d3",
    });
    expect(m.mensagens[1]?.destino).toEqual({ membroUsuarioId: OUTRO_DONO });
    expect(m.conta().situacao).toBe("teste");
  });

  it("D-1 avisa de novo, com outra chave", async () => {
    const m = montarMundo({ agora: hoje("2026-12-07", "06:00:00.000Z") });
    await m.servico.recalcularSituacoes();
    expect(m.mensagens[0]).toMatchObject({
      assunto: "Seu teste do Conforma termina amanhã",
      chaveDeduplicacao: "cobranca:teste_d1",
    });
  });

  it("nos outros dias do teste não avisa", async () => {
    for (const dia of ["2026-11-25", "2026-12-04", "2026-12-06", "2026-12-08"]) {
      const m = montarMundo({ agora: hoje(dia, "06:00:00.000Z") });
      await m.servico.recalcularSituacoes();
      expect(m.mensagens, dia).toHaveLength(0);
    }
  });

  it("teste acabou sem assinatura: a conta fica suspensa e o dono é avisado", async () => {
    const m = montarMundo({ agora: hoje("2026-12-09", "06:00:00.000Z") });
    await m.servico.recalcularSituacoes();
    expect(m.conta().situacao).toBe("suspensa");
    expect(m.mensagens.map((x) => x.chaveDeduplicacao)).toEqual([
      "cobranca:conta_suspensa",
      "cobranca:conta_suspensa",
    ]);
  });

  it("primeiro dia de atraso: a conta fica atrasada e o dono recebe o aviso de fatura vencida", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-09", "06:00:00.000Z"),
      contas: [conta({ situacao: "ativa" })],
    });
    m.vencimentosAbertos.set(ESCRITORIO, ["2026-12-08"]);
    await m.servico.recalcularSituacoes();
    expect(m.conta().situacao).toBe("atrasada");
    expect(m.mensagens[0]?.chaveDeduplicacao).toBe("cobranca:fatura_vencida");
  });

  it("segundo ao sétimo dia de atraso: atrasada, sem aviso novo", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-15", "06:00:00.000Z"),
      contas: [conta({ situacao: "atrasada" })],
    });
    m.vencimentosAbertos.set(ESCRITORIO, ["2026-12-08"]);
    await m.servico.recalcularSituacoes();
    expect(m.conta().situacao).toBe("atrasada");
    expect(m.mensagens).toHaveLength(0);
  });

  it("oitavo dia de atraso: suspensa, com aviso", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-16", "06:00:00.000Z"),
      contas: [conta({ situacao: "atrasada" })],
    });
    m.vencimentosAbertos.set(ESCRITORIO, ["2026-12-08"]);
    await m.servico.recalcularSituacoes();
    expect(m.conta().situacao).toBe("suspensa");
    expect(m.mensagens[0]?.chaveDeduplicacao).toBe("cobranca:conta_suspensa");
  });

  it("conta suspensa que continua suspensa não gera aviso todo dia", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-20", "06:00:00.000Z"),
      contas: [conta({ situacao: "suspensa" })],
    });
    await m.servico.recalcularSituacoes();
    expect(m.mensagens).toHaveLength(0);
  });

  it("cancelamento marcado para uma data vira cancelada quando a data chega", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-21"),
      contas: [conta({ situacao: "ativa", canceladaEm: hoje("2026-12-20") })],
    });
    await m.servico.recalcularSituacoes();
    expect(m.conta().situacao).toBe("cancelada");
  });

  it("uma conta com problema não impede as outras", async () => {
    const outra = conta({
      escritorioId: "22222222-2222-4222-8222-222222222222",
      asaasAssinaturaId: "sub_2",
    });
    const m = montarMundo({ agora: hoje("2026-12-09", "06:00:00.000Z"), contas: [conta(), outra] });
    const original = m.mensageiro.enfileirar.getMockImplementation()!;
    m.mensageiro.enfileirar.mockImplementationOnce(async () => {
      throw new Error("Mensageiro ainda não instalado");
    });
    m.mensageiro.enfileirar.mockImplementation(original);
    await m.servico.recalcularSituacoes();
    expect(m.conta(0).situacao).toBe("suspensa");
    expect(m.conta(1).situacao).toBe("suspensa");
    expect(m.logs.some((l) => l.includes("aviso_de_cobranca_falhou"))).toBe(true);
  });
});

describe("rotina apagar_contas_canceladas", () => {
  const cancelada = (diasAtras: number) => {
    const quando = new Date(hoje("2026-12-10").getTime() - diasAtras * 24 * 60 * 60 * 1000);
    return conta({
      situacao: "cancelada",
      canceladaEm: quando,
      apagarEm: new Date(quando.getTime() + 90 * 24 * 60 * 60 * 1000),
    });
  };
  const chaves = (m: ReturnType<typeof montarMundo>) => [
    ...new Set(m.mensagens.map((x) => x.chaveDeduplicacao)),
  ];

  it.each([
    [1, "cobranca:conta_cancelada"],
    [60, "cobranca:exclusao_60"],
    [85, "cobranca:exclusao_85"],
  ])("%i dias depois do cancelamento: aviso %s", async (dias, chave) => {
    const m = montarMundo({ agora: hoje("2026-12-10"), contas: [cancelada(dias)] });
    await m.servico.apagarContasCanceladas();
    expect(chaves(m)).toEqual([chave]);
    expect(m.apagados).toEqual([]);
  });

  it("nos outros dias não avisa nem apaga", async () => {
    for (const dias of [0, 2, 59, 61, 84, 89]) {
      const m = montarMundo({ agora: hoje("2026-12-10"), contas: [cancelada(dias)] });
      await m.servico.apagarContasCanceladas();
      expect(m.mensagens, `${dias} dias`).toHaveLength(0);
      expect(m.apagados, `${dias} dias`).toEqual([]);
    }
  });

  it("90 dias depois, apaga arquivos e usuários exclusivos antes do escritório", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-10"),
      contas: [cancelada(90)],
      exclusivos: [DONO],
    });
    await m.servico.apagarContasCanceladas();
    expect(m.usuariosApagados).toEqual([DONO]);
    expect(m.ordem).toEqual([
      `segredo:${ESCRITORIO}`,
      `arquivos:${ESCRITORIO}`,
      "usuarios",
      `escritorio:${ESCRITORIO}`,
    ]);
  });

  it("90 dias depois, apaga a instância da Evolution e o segredo do Vault antes do escritório", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-10"),
      contas: [cancelada(90)],
      instancia: "conforma-aaaa",
    });
    await m.servico.apagarContasCanceladas();
    expect(m.ordem).toEqual([
      "evolution:conforma-aaaa",
      `segredo:${ESCRITORIO}`,
      `arquivos:${ESCRITORIO}`,
      "usuarios",
      `escritorio:${ESCRITORIO}`,
    ]);
  });

  it("sem WhatsApp conectado não chama a Evolution", async () => {
    const m = montarMundo({ agora: hoje("2026-12-10"), contas: [cancelada(90)] });
    await m.servico.apagarContasCanceladas();
    expect(m.evolution.desconectar).not.toHaveBeenCalled();
    expect(m.apagados).toEqual([ESCRITORIO]);
  });

  it("se a Evolution falhar, o escritório e o segredo ficam para a rotina do dia seguinte", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-10"),
      contas: [cancelada(90)],
      instancia: "conforma-aaaa",
      falhaNaEvolution: true,
    });
    await m.servico.apagarContasCanceladas();
    expect(m.apagados).toEqual([]);
    expect(m.ordem).toEqual([]);
    expect(m.logs.join(" ")).toContain("exclusao_falhou");
  });

  it("usuário que também é de outro escritório fica (a lista exclusiva vem vazia)", async () => {
    const m = montarMundo({ agora: hoje("2026-12-10"), contas: [cancelada(90)], exclusivos: [] });
    await m.servico.apagarContasCanceladas();
    expect(m.usuariosApagados).toEqual([]);
    expect(m.apagados).toEqual([ESCRITORIO]);
  });

  it("se apagar os usuários falhar, o escritório fica para a rotina do dia seguinte", async () => {
    const m = montarMundo({
      agora: hoje("2026-12-10"),
      contas: [cancelada(90)],
      falhaNosUsuarios: true,
    });
    await m.servico.apagarContasCanceladas();
    expect(m.apagados).toEqual([]);
    expect(m.logs.join(" ")).toContain("exclusao_falhou");
  });

  it("90 dias depois, apaga o escritório", async () => {
    const m = montarMundo({ agora: hoje("2026-12-10"), contas: [cancelada(90)] });
    await m.servico.apagarContasCanceladas();
    expect(m.apagados).toEqual([ESCRITORIO]);
  });

  it("conta cancelada que assinou de novo (apagarEm limpo) nunca é apagada", async () => {
    const m = montarMundo({
      agora: hoje("2027-06-10"),
      contas: [{ ...cancelada(200), apagarEm: null, situacao: "suspensa" }],
    });
    await m.servico.apagarContasCanceladas();
    expect(m.apagados).toEqual([]);
  });
});

describe("módulo montado no worker", () => {
  function base() {
    const feitos: string[] = [];
    const banco = {} as never;
    return {
      feitos,
      base: {
        banco,
        fila: {} as PortaFila,
        mensageiro: { enfileirar: async () => ({ mensagemId: "m" }) },
        log: () => {},
        agora: () => hoje("2026-12-07"),
      },
    };
  }

  it("registra o consumidor da fila cobranca e as duas rotinas, sem ler variável de ambiente", () => {
    const { base: b } = base();
    const modulo = montar(b);
    expect(modulo.consumidores.map((c) => c.fila)).toEqual(["cobranca"]);
    expect(Object.keys(modulo.rotinas).sort()).toEqual([
      "apagar_contas_canceladas",
      "recalcular_situacoes",
    ]);
  });

  it("mensagem que não é { eventoId } vai para o arquivo", async () => {
    const { base: b } = base();
    const [consumidor] = montar(b).consumidores;
    const feitos: string[] = [];
    const fila: PortaFila = {
      enviar: async () => 1,
      ler: async (): Promise<MensagemDaFila[]> => [
        {
          id: 7,
          tentativas: 1,
          enfileiradaEm: "2026-12-07T10:00:00Z",
          mensagem: { qualquer: "coisa" },
        },
      ],
      apagar: async () => void feitos.push("apagar"),
      arquivar: async () => void feitos.push("arquivar"),
      adiar: async () => void feitos.push("adiar"),
    };
    await processarUmaVez(fila, consumidor!, () => {});
    expect(feitos).toEqual(["arquivar"]);
  });
});
