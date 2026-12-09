import type { Mensageiro, MensagemNova } from "@conforma/dominio/mensagem";
import type { FatosDoResumo } from "@conforma/dominio/resumo";
import { redigirComGuardas } from "@conforma/ia/redacao";
import { criarFalsasDaRedacao, type FalsasDaRedacao } from "@conforma/ia/testes";
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { consumidorDeRotinas, processarUmaVez, type PortaFila } from "../fila.ts";
import { montarComDependencias } from "./index.ts";
import type {
  DependenciasDoResumo,
  DestinatarioDoResumo,
  RepositorioDoResumo,
  ResumoParaGravar,
} from "./portas.ts";

const ESCRITORIO = "e0e0e0e0-e0e0-40e0-80e0-000000000013";
const DONO = "a1a1a1a1-a1a1-41a1-81a1-000000000013";
const OUTRO_ESCRITORIO = "e1e1e1e1-e1e1-41e1-81e1-000000000013";
const ANA = "a2a2a2a2-a2a2-42a2-82a2-000000000013";
const BETO = "a3a3a3a3-a3a3-43a3-83a3-000000000013";
const QUINTA = new Date("2026-12-03T10:30:00.000Z"); // 7h30 de Brasília
const DIA = "2026-12-03";
const CLIENTE = "Padaria Pão Quente";

const vazio: FatosDoResumo = {
  dia: DIA,
  pendenciasNovas: { bloqueia: 0, corrigir: 0, revisar: 0 },
  causas: [],
  notasFaltando: 0,
  clientesSemNota: 0,
  avisosQueFalharam: 0,
  conta: null,
};
const daAna: FatosDoResumo = {
  ...vazio,
  pendenciasNovas: { bloqueia: 0, corrigir: 2, revisar: 0 },
  causas: [
    {
      causaId: "f1f1f1f1-f1f1-41f1-81f1-000000000013",
      clienteId: "c1c1c1c1-c1c1-41c1-81c1-000000000013",
      clienteNome: CLIENTE,
      clienteRegime: "regular",
      codigo: "base_diferente",
      gravidade: "corrigir",
      notasAbertas: 6,
    },
  ],
};

function montar(agora = QUINTA) {
  const estado = {
    destinatarios: [
      {
        escritorioId: ESCRITORIO,
        usuarioId: DONO,
        papel: "dono",
        emailLigado: true,
        whatsappLigado: false,
        resumoGravado: null,
      },
      {
        escritorioId: ESCRITORIO,
        usuarioId: ANA,
        papel: "analista",
        emailLigado: true,
        whatsappLigado: false,
        resumoGravado: null,
      },
      {
        escritorioId: ESCRITORIO,
        usuarioId: BETO,
        papel: "analista",
        emailLigado: true,
        whatsappLigado: false,
        resumoGravado: null,
      },
    ] as DestinatarioDoResumo[],
    fatos: new Map<string, FatosDoResumo>([
      [DONO, vazio],
      [ANA, daAna],
      [BETO, vazio],
    ]),
    gravados: new Map<string, ResumoParaGravar & { id: string; mensagemId: string | null }>(),
    descadastros: [] as { usuarioId: string; tokenHash: string; validadeDias: number }[],
    mensagens: [] as MensagemNova[],
    mensageiroForaDoAr: new Set<string>(),
    apagados: [] as number[],
    consultasDeDestinatarios: 0,
    linhas: [] as string[],
  };

  const repo: RepositorioDoResumo = {
    async destinatarios() {
      estado.consultasDeDestinatarios += 1;
      return estado.destinatarios
        .filter((d) => !estado.gravados.get(`${d.escritorioId}:${d.usuarioId}:${DIA}`)?.mensagemId)
        .map((d) => {
          const g = estado.gravados.get(`${d.escritorioId}:${d.usuarioId}:${DIA}`);
          return { ...d, resumoGravado: g ? { id: g.id, texto: g.texto } : null };
        });
    },
    async fatos(_escritorio, usuario) {
      return estado.fatos.get(usuario) ?? null;
    },
    async gravar(r) {
      const chave = `${r.escritorioId}:${r.usuarioId}:${r.dia}`;
      const existente = estado.gravados.get(chave);
      if (existente) return existente.id;
      const id = `b0b0b0b0-b0b0-40b0-80b0-${String(estado.gravados.size + 1).padStart(12, "0")}`;
      estado.gravados.set(chave, { ...r, id, mensagemId: null });
      return id;
    },
    async ligarAMensagem(resumoId, mensagemId) {
      const g = [...estado.gravados.values()].find((x) => x.id === resumoId);
      if (!g) return false;
      g.mensagemId = mensagemId;
      return true;
    },
    async criarDescadastro(_e, usuarioId, tokenHash, validadeDias) {
      estado.descadastros.push({ usuarioId, tokenHash, validadeDias });
      return true;
    },
    async apagarAntigos(dias) {
      estado.apagados.push(dias);
      return 0;
    },
  };

  let ia: FalsasDaRedacao = criarFalsasDaRedacao();
  ia.estado.config = { ligada: true, tom: "proximo" };
  ia.estado.nomes = [CLIENTE, "Beto", "Ana"];
  const mensageiro: Mensageiro = {
    async enfileirar(m) {
      if (estado.mensageiroForaDoAr.has(JSON.stringify(m.destino))) throw new Error("fora do ar");
      estado.mensagens.push(m);
      return {
        mensagemId: `d0d0d0d0-d0d0-40d0-80d0-${String(estado.mensagens.length).padStart(12, "0")}`,
      };
    },
  };
  let sequencia = 0;
  const filaVazia: PortaFila = {
    enviar: async () => 1,
    ler: async () => [],
    apagar: async () => {},
    arquivar: async () => {},
    adiar: async () => {},
  };
  const dependencias: DependenciasDoResumo = {
    repo,
    redigir: (pedido, valores, escritorioId) =>
      redigirComGuardas(ia, pedido, valores, escritorioId),
    urlPublica: () => "https://conforma.exemplo",
    novoToken: () => `token-${++sequencia}`,
    hashDoToken: (t) => createHash("sha256").update(t).digest("hex"),
  };
  const modulo = montarComDependencias({
    ...dependencias,
    mensageiro,
    agora: () => agora,
    log: (evento, campos) => estado.linhas.push(JSON.stringify({ evento, ...campos })),
  });
  const consumidor = consumidorDeRotinas(modulo.rotinas, z.object({ rotina: z.string() }));

  async function rodar() {
    const itens = [
      {
        id: 1,
        tentativas: 1,
        enfileiradaEm: agora.toISOString(),
        mensagem: { rotina: "resumo_da_manha" },
      },
    ];
    const fila: PortaFila = {
      ...filaVazia,
      ler: async () => itens.splice(0, 1),
      adiar: async () => {
        estado.linhas.push(JSON.stringify({ evento: "rotina_adiada" }));
      },
    };
    await processarUmaVez(fila, consumidor, (evento, campos) =>
      estado.linhas.push(JSON.stringify({ evento, ...campos })),
    );
  }
  const usarIa = (nova: FalsasDaRedacao) => (ia = nova);
  return {
    estado,
    rodar,
    get ia() {
      return ia;
    },
    usarIa,
  };
}

const paraAna = (m: MensagemNova) =>
  "membroUsuarioId" in m.destino && m.destino.membroUsuarioId === ANA;

describe("rotina resumo_da_manha", () => {
  let t: ReturnType<typeof montar>;
  beforeEach(() => {
    t = montar();
  });

  it("manda uma mensagem a quem tem novidade e pula os vazios sem chamar a IA", async () => {
    await t.rodar();
    expect(t.estado.mensagens).toHaveLength(1);
    expect(paraAna(t.estado.mensagens[0]!)).toBe(true);
    expect(t.ia.redatorFalso.redigir).toHaveBeenCalledTimes(1);
    expect(t.ia.estado.textosReservados).toBe(1);
  });

  it("entrega ao Mensageiro como resumo_manha, com a chave da pessoa e do dia", async () => {
    await t.rodar();
    expect(t.estado.mensagens[0]).toMatchObject({
      escritorioId: ESCRITORIO,
      tipo: "resumo_manha",
      destino: { membroUsuarioId: ANA },
      preferencia: "email",
      chaveDeduplicacao: `resumo:${ESCRITORIO}:${ANA}:${DIA}`,
      assunto: "Resumo da manhã de 03/12/2026",
    });
  });

  it("rodar duas vezes no mesmo dia não manda de novo nem gasta outro texto", async () => {
    await t.rodar();
    await t.rodar();
    expect(t.estado.mensagens).toHaveLength(1);
    expect(t.ia.redatorFalso.redigir).toHaveBeenCalledTimes(1);
    expect(t.ia.estado.textosReservados).toBe(1);
    expect(t.estado.gravados.size).toBe(1);
  });

  it("a mesma pessoa em dois escritórios recebe um resumo em cada um, com chaves diferentes", async () => {
    t.estado.destinatarios.push({
      escritorioId: OUTRO_ESCRITORIO,
      usuarioId: ANA,
      papel: "analista",
      emailLigado: true,
      whatsappLigado: false,
      resumoGravado: null,
    });
    await t.rodar();
    const deAna = t.estado.mensagens.filter(paraAna);
    expect(deAna.map((m) => m.escritorioId).sort()).toEqual([ESCRITORIO, OUTRO_ESCRITORIO].sort());
    expect(deAna.map((m) => m.chaveDeduplicacao).sort()).toEqual(
      [`resumo:${ESCRITORIO}:${ANA}:${DIA}`, `resumo:${OUTRO_ESCRITORIO}:${ANA}:${DIA}`].sort(),
    );
    await t.rodar();
    expect(t.estado.mensagens.filter(paraAna)).toHaveLength(2);
  });

  it("sábado, domingo e feriado nacional não têm resumo, e nem consulta o banco", async () => {
    for (const dia of [
      "2026-12-05T10:30:00Z",
      "2026-12-06T10:30:00Z",
      "2026-11-20T10:30:00Z",
      "2026-04-03T10:30:00Z",
    ]) {
      const x = montar(new Date(dia));
      await x.rodar();
      expect(x.estado.mensagens).toHaveLength(0);
      expect(x.estado.consultasDeDestinatarios).toBe(0);
    }
  });

  it("a mensagem leva o texto da IA primeiro e a lista do sistema depois, com os links", async () => {
    t.ia.responder("Bom dia, equipe! Em {cliente_1} um ajuste resolve {notas_1} notas.");
    await t.rodar();
    const texto = t.estado.mensagens[0]!.texto;
    expect(texto.startsWith(`Bom dia, equipe! Em ${CLIENTE} um ajuste resolve 6 notas.\n\n`)).toBe(
      true,
    );
    expect(texto).toContain(
      "- Pendências novas: 2 para corrigir https://conforma.exemplo/pendencias?responsavel=eu",
    );
    expect(texto).toContain(
      `${CLIENTE}: 1 ajuste resolve 6 notas (Base de cálculo diferente) https://conforma.exemplo/pendencias?clienteId=c1c1c1c1-c1c1-41c1-81c1-000000000013&codigo=base_diferente`,
    );
    expect(t.ia.estado.textosReservados).toBe(1);
  });

  it("o e-mail leva o link de descadastro de uso único, e só o hash do token vai para o banco", async () => {
    await t.rodar();
    const texto = t.estado.mensagens[0]!.texto;
    expect(texto).toContain(
      "Não quero mais receber este e-mail: https://conforma.exemplo/descadastro?token=token-1",
    );
    expect(t.estado.descadastros).toEqual([
      {
        usuarioId: ANA,
        tokenHash: createHash("sha256").update("token-1").digest("hex"),
        validadeDias: 180,
      },
    ]);
    expect(JSON.stringify(t.estado.descadastros)).not.toContain("token-1");
  });

  it("quem desligou o e-mail e usa WhatsApp recebe por WhatsApp, sem link de descadastro", async () => {
    t.estado.destinatarios[1] = {
      ...t.estado.destinatarios[1]!,
      emailLigado: false,
      whatsappLigado: true,
    };
    await t.rodar();
    expect(t.estado.mensagens[0]).toMatchObject({ preferencia: "whatsapp" });
    expect(t.estado.mensagens[0]!.texto).not.toContain("descadastro");
    expect(t.estado.descadastros).toHaveLength(0);
  });

  it("quem desligou os dois canais não recebe, e a IA não é chamada", async () => {
    t.estado.destinatarios[1] = {
      ...t.estado.destinatarios[1]!,
      emailLigado: false,
      whatsappLigado: false,
    };
    await t.rodar();
    expect(t.estado.mensagens).toHaveLength(0);
    expect(t.ia.redatorFalso.redigir).not.toHaveBeenCalled();
    expect(t.estado.gravados.size).toBe(0);
  });

  it("o dono recebe a lista do escritório inteiro, sem filtrar por responsável", async () => {
    t.estado.fatos.set(DONO, {
      ...vazio,
      pendenciasNovas: { bloqueia: 1, corrigir: 0, revisar: 0 },
      conta: { lotesEmQuarentena: 2, situacao: "ativa", diasRestantes: null },
    });
    await t.rodar();
    const dono = t.estado.mensagens.find(
      (m) => "membroUsuarioId" in m.destino && m.destino.membroUsuarioId === DONO,
    )!;
    expect(dono.texto).toContain(
      "- Pendências novas: 1 bloqueia https://conforma.exemplo/pendencias\n",
    );
    expect(dono.texto).toContain(
      "Lotes na quarentena: 2 https://conforma.exemplo/configuracoes/conexoes/quarentena",
    );
  });

  it("o pedido que chega à IA não tem razão social, CNPJ nem CPF", async () => {
    await t.rodar();
    const corpo = JSON.stringify(t.ia.estado.pedidosParaIa);
    expect(corpo).not.toContain("Padaria");
    expect(corpo).not.toMatch(/\d{11,}/);
    expect(t.ia.estado.pedidosParaIa[0]?.tipo).toBe("resumo_manha");
  });

  it("a IA com número inventado é recusada e sai o texto de reserva, com a mesma lista", async () => {
    t.ia.responder("Bom dia! São 40 notas esperando.");
    await t.rodar();
    const m = t.estado.mensagens[0]!;
    expect(m.texto).not.toContain("40 notas");
    expect(m.texto).toContain("Este é o resumo de hoje:");
    expect(m.texto).toContain(`Em ${CLIENTE}`);
    expect(m.texto).toContain("- Pendências novas: 2 para corrigir");
    expect([...t.estado.gravados.values()][0]).toMatchObject({
      origem: "reserva",
      motivo: "saida_recusada:digito",
    });
  });

  it("a IA fora do ar e a IA desligada também caem na reserva", async () => {
    t.ia.redatorFalso.redigir.mockRejectedValue(new Error("fora do ar"));
    await t.rodar();
    expect([...t.estado.gravados.values()][0]).toMatchObject({
      origem: "reserva",
      motivo: "ia_indisponivel",
    });

    const x = montar();
    x.ia.estado.config = { ligada: false, tom: "proximo" };
    await x.rodar();
    expect([...x.estado.gravados.values()][0]).toMatchObject({
      origem: "reserva",
      motivo: "desligada",
    });
    expect(x.estado.mensagens).toHaveLength(1);
  });

  it("o texto da IA aceito fica gravado como da IA, sem a lista", async () => {
    t.ia.responder("Bom dia! Em {cliente_1} um ajuste resolve {notas_1} notas.");
    await t.rodar();
    const gravado = [...t.estado.gravados.values()][0]!;
    expect(gravado).toMatchObject({ origem: "ia", modelo: "gpt-5.4-mini", motivo: null });
    expect(gravado.texto).toBe(`Bom dia! Em ${CLIENTE} um ajuste resolve 6 notas.`);
    expect(gravado.texto).not.toContain("https://");
  });

  it("se uma tentativa parou no meio, a seguinte reaproveita o texto gravado e não chama a IA", async () => {
    t.estado.gravados.set(`${ESCRITORIO}:${ANA}:${DIA}`, {
      id: "b0b0b0b0-b0b0-40b0-80b0-999999999999",
      escritorioId: ESCRITORIO,
      usuarioId: ANA,
      dia: DIA,
      texto: "Texto que já estava gravado.",
      origem: "ia",
      modelo: "gpt-5.4-mini",
      motivo: null,
      mensagemId: null,
    });
    await t.rodar();
    expect(t.ia.redatorFalso.redigir).not.toHaveBeenCalled();
    expect(t.estado.mensagens).toHaveLength(1);
    expect(t.estado.mensagens[0]!.texto.startsWith("Texto que já estava gravado.")).toBe(true);
  });

  it("se o Mensageiro falha para uma pessoa, as outras saem e a rotina é repetida depois", async () => {
    t.estado.fatos.set(BETO, daAna);
    t.estado.mensageiroForaDoAr.add(JSON.stringify({ membroUsuarioId: ANA }));
    await t.rodar();
    expect(t.estado.mensagens).toHaveLength(1);
    expect(t.estado.mensagens[0]!.destino).toEqual({ membroUsuarioId: BETO });
    expect(t.estado.linhas.join("\n")).toContain("mensagem_adiada");

    t.estado.mensageiroForaDoAr.clear();
    await t.rodar();
    expect(
      t.estado.mensagens
        .map((m) => (m.destino as { membroUsuarioId: string }).membroUsuarioId)
        .sort(),
    ).toEqual([ANA, BETO].sort());
    expect(t.ia.redatorFalso.redigir).toHaveBeenCalledTimes(2);
  });

  it("limpa os resumos com mais de 90 dias", async () => {
    await t.rodar();
    expect(t.estado.apagados).toEqual([90]);
  });

  it("o log não leva nome de cliente, texto nem e-mail", async () => {
    await t.rodar();
    const log = t.estado.linhas.join("\n");
    expect(log).toContain("resumo_da_manha");
    expect(log).not.toContain("Padaria");
    expect(log).not.toContain("Bom dia");
    expect(log).not.toContain("@");
  });
});
