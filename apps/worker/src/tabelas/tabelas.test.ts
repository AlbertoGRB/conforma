import type { DadosDoMotor, TabelasParaGravar } from "@conforma/dominio/classificacao";
import { chaveDaVersao } from "@conforma/dominio/classificacao";
import type { LeitorDeDadosAbertos } from "@conforma/motor-receita";
import { describe, expect, it } from "vitest";
import { ErroTemporario } from "../fila.ts";
import type { RepositorioDeTabelas } from "./portas.ts";
import { criarRotinasDeTabelas } from "./servico.ts";

const contexto = { idMensagem: 1, tentativas: 1, log: () => {} };

const versao = (db: string) => ({
  versaoApp: "1.7.2",
  versaoDb: db,
  dataVersaoDb: "2026-11-09",
  descricaoVersaoDb: "texto",
});

const dados = (db = "V0073"): DadosDoMotor => ({
  versao: versao(db),
  dataReferencia: "2026-12-03",
  classificacoes: [
    {
      codigo: "000001",
      descricao: "Tributada integralmente",
      tipoAliquota: "Padrão",
      nomenclatura: "NCM",
      descricaoTratamentoTributario: "Tributação integral",
      percentualReducaoCbs: 0,
      percentualReducaoIbsUf: 0,
      percentualReducaoIbsMun: 0,
      dataAtualizacao: "2026-10-01",
      tiposDfe: [{ sigla: "NF-e", descricao: "Nota Fiscal Eletrônica" }],
    },
  ],
  situacoes: [{ codigo: "000", descricao: "Tributação integral", classificacoes: ["000001"] }],
  fundamentacoes: [],
  ncms: [{ ncm: "22030000", descricao: "Bebidas" }],
  nbs: [{ codigo: "101011100", descricao: "Construção" }],
  nbsPorClassificacao: {},
});

function montar(
  opcoes: {
    gravada?: string | null;
    versaoDoMotor?: ReturnType<LeitorDeDadosAbertos["versao"]>;
    tabelas?: ReturnType<LeitorDeDadosAbertos["tabelas"]>;
    jaTrocada?: boolean;
    agora?: Date;
  } = {},
) {
  const trocadas: TabelasParaGravar[] = [];
  const datasPedidas: string[] = [];
  let leiturasDeTabelas = 0;
  const logs: { evento: string; campos?: Record<string, unknown> | undefined }[] = [];
  const repositorio: RepositorioDeTabelas = {
    async versaoGravada() {
      return opcoes.gravada ?? null;
    },
    async trocar(t) {
      trocadas.push(t);
      return !opcoes.jaTrocada;
    },
  };
  const leitor: LeitorDeDadosAbertos = {
    versao: () => opcoes.versaoDoMotor ?? Promise.resolve({ ok: true, dados: versao("V0073") }),
    tabelas: (data) => {
      leiturasDeTabelas += 1;
      datasPedidas.push(data);
      return opcoes.tabelas ?? Promise.resolve({ ok: true, dados: dados() });
    },
  };
  const rotinas = criarRotinasDeTabelas({
    repositorio,
    leitor,
    agora: () => opcoes.agora ?? new Date("2026-12-03T10:00:00Z"),
    log: (evento, campos) => logs.push({ evento, campos }),
  });
  return {
    copiar: () => rotinas["copiar_tabelas_do_motor"]!(contexto),
    trocadas,
    datasPedidas,
    leituras: () => leiturasDeTabelas,
    logs,
  };
}

const foraDoAr = Promise.resolve({
  ok: false as const,
  erro: { tipo: "INDISPONIVEL" as const, codigo: "MOTOR_INDISPONIVEL", mensagem: "fora" },
});

describe("rotina copiar_tabelas_do_motor", () => {
  it("na primeira vez lê as tabelas e troca", async () => {
    const m = montar();
    await m.copiar();
    expect(m.trocadas).toHaveLength(1);
    expect(m.trocadas[0]?.versao.chave).toBe(chaveDaVersao(versao("V0073")));
    expect(m.trocadas[0]?.classificacoes).toHaveLength(1);
    expect(m.logs.map((l) => l.evento)).toContain("tabelas_do_motor_copiadas");
  });

  it("com a mesma versão não lê as tabelas nem troca: não duplica", async () => {
    const m = montar({ gravada: chaveDaVersao(versao("V0073")) });
    await m.copiar();
    expect(m.leituras()).toBe(0);
    expect(m.trocadas).toHaveLength(0);
    expect(m.logs.map((l) => l.evento)).toContain("tabelas_do_motor_ja_copiadas");
  });

  it("com a versão nova troca por inteiro", async () => {
    const m = montar({
      gravada: chaveDaVersao(versao("V0072")),
      versaoDoMotor: Promise.resolve({ ok: true, dados: versao("V0073") }),
    });
    await m.copiar();
    expect(m.trocadas).toHaveLength(1);
    expect(m.trocadas[0]?.versao.versaoDb).toBe("V0073");
  });

  it("se o banco diz que outra cópia chegou antes, só registra", async () => {
    const m = montar({ jaTrocada: true });
    await m.copiar();
    expect(m.logs.map((l) => l.evento)).toContain("tabelas_do_motor_ja_copiadas");
    expect(m.logs.map((l) => l.evento)).not.toContain("tabelas_do_motor_copiadas");
  });

  it("motor fora do ar na versão: tenta de novo mais tarde e não grava nada", async () => {
    const m = montar({ gravada: "antiga", versaoDoMotor: foraDoAr });
    await expect(m.copiar()).rejects.toBeInstanceOf(ErroTemporario);
    expect(m.trocadas).toHaveLength(0);
    expect(m.leituras()).toBe(0);
  });

  it("motor cai no meio da leitura das tabelas: tenta de novo e não grava nada", async () => {
    const m = montar({ gravada: "antiga", tabelas: foraDoAr });
    await expect(m.copiar()).rejects.toBeInstanceOf(ErroTemporario);
    expect(m.trocadas).toHaveLength(0);
  });

  it("motor que responde fora do contrato também não apaga nada", async () => {
    const m = montar({
      gravada: "antiga",
      tabelas: Promise.resolve({
        ok: false,
        erro: { tipo: "CONTRATO", codigo: "RESPOSTA_FORA_DO_CONTRATO", mensagem: "x" },
      }),
    });
    await expect(m.copiar()).rejects.toBeInstanceOf(ErroTemporario);
    expect(m.trocadas).toHaveLength(0);
  });

  it("tabela vazia do motor não vira troca", async () => {
    const vazio = { ...dados(), classificacoes: [] };
    const m = montar({ gravada: "antiga", tabelas: Promise.resolve({ ok: true, dados: vazio }) });
    await expect(m.copiar()).rejects.toThrow(/vazia/);
    expect(m.trocadas).toHaveLength(0);
  });

  it("pede as tabelas pela data de hoje em Brasília", async () => {
    const m = montar({ agora: new Date("2026-12-04T02:00:00Z") });
    await m.copiar();
    expect(m.datasPedidas).toEqual(["2026-12-03"]);
  });

  it("o log leva só contagens e a versão, nunca o conteúdo das tabelas", async () => {
    const m = montar();
    await m.copiar();
    const texto = JSON.stringify(m.logs);
    expect(texto).not.toContain("Bebidas");
    expect(texto).not.toContain("Tributada integralmente");
    expect(m.logs.find((l) => l.evento === "tabelas_do_motor_copiadas")?.campos).toMatchObject({
      classificacoes: 1,
      ncms: 1,
      nbs: 1,
      versaoDb: "V0073",
    });
  });
});
