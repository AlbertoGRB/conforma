import { hashDoDestino } from "@conforma/dominio/mensagem";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ESCRITORIO, OUTRO_ESCRITORIO, SEGREDO_DO_DESTINO } from "./testes/falsos.ts";
import { montarModuloDeTeste, TELEFONE_DO_CONTATO, TEXTO_DO_AVISO } from "./testes/modulo.ts";

describe("Mensageiro.enfileirar", () => {
  it("grava a mensagem só com a máscara e o hash, e enfileira apenas o id", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const contato = t.novoContato();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));

    const linha = await t.repo.obter(mensagemId);
    expect(linha).toMatchObject({
      escritorioId: ESCRITORIO,
      tipo: "aviso_cliente",
      canal: "whatsapp",
      contatoId: contato,
      destinoMascarado: "+55 11 9••••-1234",
      situacao: "na_fila",
      texto: TEXTO_DO_AVISO,
    });
    expect(linha?.destinoHash).toBe(hashDoDestino(TELEFONE_DO_CONTATO, SEGREDO_DO_DESTINO));
    expect(linha?.destinoHash).not.toBe(
      createHash("sha256").update(TELEFONE_DO_CONTATO).digest("hex"),
    );
    expect(JSON.stringify(linha)).not.toContain(TELEFONE_DO_CONTATO);

    expect(t.fila.itens).toHaveLength(1);
    expect(t.fila.itens[0]?.fila).toBe("mensagens");
    expect(t.fila.itens[0]?.mensagem).toEqual({ mensagemId, preferencia: "auto" });
  });

  it("o primeiro aviso dentro da janela sai já; o segundo espera o intervalo sorteado", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const contato = t.novoContato();
    const primeira = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    const segunda = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    const a = await t.repo.obter(primeira.mensagemId);
    const b = await t.repo.obter(segunda.mensagemId);
    expect(a?.agendadaPara).toEqual(t.relogio.agora);
    expect((b?.agendadaPara.getTime() ?? 0) - (a?.agendadaPara.getTime() ?? 0)).toBe(45_000);
  });

  it("dez mensagens para dez contatos ficam 20 a 45 s uma da outra", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const ids: string[] = [];
    for (let i = 0; i < 10; i++) {
      const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
      ids.push(mensagemId);
    }
    const horarios = await Promise.all(
      ids.map(async (id) => (await t.repo.obter(id))?.agendadaPara),
    );
    for (let i = 1; i < horarios.length; i++) {
      const segundos = ((horarios[i]?.getTime() ?? 0) - (horarios[i - 1]?.getTime() ?? 0)) / 1000;
      expect(segundos).toBeGreaterThanOrEqual(20);
      expect(segundos).toBeLessThanOrEqual(45);
    }
  });

  it("a 151ª do dia espera as 8h do dia seguinte", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const contato = t.novoContato();
    for (let i = 0; i < 150; i++) {
      await t.repo.gravar({
        escritorioId: ESCRITORIO,
        tipo: "aviso_cliente",
        canal: "whatsapp",
        contatoId: contato,
        membroUsuarioId: null,
        destinoMascarado: "x",
        destinoHash: "a".repeat(64),
        chaveDeduplicacao: `antiga-${i}`,
        assunto: null,
        texto: "x",
        situacao: "enviada",
        erro: null,
        agendadaPara: new Date("2026-11-25T12:00:00Z"),
      });
    }
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    expect((await t.repo.obter(mensagemId))?.agendadaPara).toEqual(
      new Date("2026-11-26T11:00:00Z"),
    );
    expect(t.fila.itens[0]?.visivelEm).toBe(new Date("2026-11-26T11:00:00Z").getTime());
  });

  it("às 20h01 espera as 8h", async () => {
    const t = montarModuloDeTeste("2026-11-25T23:01:00Z");
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    expect((await t.repo.obter(mensagemId))?.agendadaPara).toEqual(
      new Date("2026-11-26T11:00:00Z"),
    );
  });

  it("o teto menor que 150, configurado pelo dono, vale", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero({ tetoDiario: 2 });
    const contato = t.novoContato();
    const horarios: Date[] = [];
    for (let i = 0; i < 3; i++) {
      const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
      const linha = await t.repo.obter(mensagemId);
      if (linha) horarios.push(linha.agendadaPara);
    }
    expect(horarios[2]).toEqual(new Date("2026-11-26T11:00:00Z"));
    expect(horarios[1]?.getTime()).toBeLessThan(new Date("2026-11-26T11:00:00Z").getTime());
  });

  it("a mesma chave para o mesmo contato em 24 h entra uma vez só", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const contato = t.novoContato();
    const primeira = await t.mensageiro.enfileirar(
      t.aviso({ contatoId: contato }, { chaveDeduplicacao: "notas-novembro" }),
    );
    const repetida = await t.mensageiro.enfileirar(
      t.aviso({ contatoId: contato }, { chaveDeduplicacao: "notas-novembro" }),
    );
    expect(repetida.mensagemId).not.toBe(primeira.mensagemId);
    expect(await t.repo.obter(repetida.mensagemId)).toMatchObject({
      situacao: "descartada",
      erro: "duplicada",
    });
    expect(t.fila.itens).toHaveLength(1);
  });

  it("outro contato, outra chave ou 25 h depois não é repetição", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const contato = t.novoContato({ telefone: "+5511911112222" });
    const outro = t.novoContato({ telefone: "+5511933334444" });
    await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }, { chaveDeduplicacao: "k" }));
    await t.mensageiro.enfileirar(t.aviso({ contatoId: outro }, { chaveDeduplicacao: "k" }));
    await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }, { chaveDeduplicacao: "outra" }));
    t.relogio.avancar(25 * 3600);
    await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }, { chaveDeduplicacao: "k" }));
    expect(t.fila.itens).toHaveLength(4);
  });

  it("contato com recebeAvisos desligado nunca recebe: fica descartada e nada entra na fila", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const contato = t.novoContato({ recebeAvisos: false });
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    expect(await t.repo.obter(mensagemId)).toMatchObject({
      situacao: "descartada",
      erro: "nao_recebe_avisos",
    });
    expect(t.fila.itens).toHaveLength(0);
  });

  it("com o número fora do ar o aviso sai já, pelo e-mail, sem esperar a agenda do WhatsApp", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero({ situacao: "caiu" });
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    expect(await t.repo.obter(mensagemId)).toMatchObject({ canal: "email" });
    expect(t.fila.itens[0]?.visivelEm).toBe(t.relogio.agora.getTime());
  });

  it("a equipe recebe por e-mail, com o endereço mascarado", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    t.estado.emailsDosMembros.set("m1", "dona.da.casa@exemplo.test");
    const { mensagemId } = await t.mensageiro.enfileirar(
      t.aviso({ membroUsuarioId: "m1" }, { preferencia: "email" }),
    );
    const linha = await t.repo.obter(mensagemId);
    expect(linha).toMatchObject({
      canal: "email",
      membroUsuarioId: "m1",
      destinoMascarado: "d•••@exemplo.test",
    });
  });

  describe("resumo da manhã (013): só os canais que a própria pessoa ligou", () => {
    const resumo = (t: ReturnType<typeof montarModuloDeTeste>, preferencia: "email" | "whatsapp") =>
      t.aviso({ membroUsuarioId: "m1" }, { tipo: "resumo_manha", preferencia });

    it("com o e-mail ligado e sem número, vai por e-mail", async () => {
      const t = montarModuloDeTeste();
      t.ligarNumero();
      t.estado.canaisDoResumo.set("m1", { email: "ana.sintetica@exemplo.test", telefone: null });
      const { mensagemId } = await t.mensageiro.enfileirar(resumo(t, "email"));
      expect(await t.repo.obter(mensagemId)).toMatchObject({
        canal: "email",
        situacao: "na_fila",
        destinoMascarado: "a•••@exemplo.test",
      });
    });

    it("com o número e o aceite, vai por WhatsApp e só a máscara fica na tabela", async () => {
      const t = montarModuloDeTeste();
      t.ligarNumero();
      t.estado.canaisDoResumo.set("m1", { email: null, telefone: "+5511912345678" });
      const { mensagemId } = await t.mensageiro.enfileirar(resumo(t, "whatsapp"));
      const linha = await t.repo.obter(mensagemId);
      expect(linha).toMatchObject({ canal: "whatsapp", destinoMascarado: "+55 11 9••••-5678" });
      expect(JSON.stringify(linha)).not.toContain("912345678");
    });

    it("com o e-mail desligado e sem número, a mensagem é descartada", async () => {
      const t = montarModuloDeTeste();
      t.ligarNumero();
      t.estado.canaisDoResumo.set("m1", { email: null, telefone: null });
      const { mensagemId } = await t.mensageiro.enfileirar(resumo(t, "email"));
      expect(await t.repo.obter(mensagemId)).toMatchObject({
        situacao: "descartada",
        erro: "nao_recebe_avisos",
      });
      expect(t.fila.itens).toHaveLength(0);
    });

    it("com o e-mail desligado e o WhatsApp fora do ar, não cai para e-mail nenhum", async () => {
      const t = montarModuloDeTeste();
      t.ligarNumero({ situacao: "caiu" });
      t.estado.canaisDoResumo.set("m1", { email: null, telefone: "+5511912345678" });
      const { mensagemId } = await t.mensageiro.enfileirar(resumo(t, "whatsapp"));
      expect((await t.repo.obter(mensagemId))?.canal).toBeNull();
    });

    it("a equipe de outros tipos continua só com o e-mail do login", async () => {
      const t = montarModuloDeTeste();
      t.ligarNumero();
      t.estado.emailsDosMembros.set("m1", "dona.da.casa@exemplo.test");
      t.estado.canaisDoResumo.set("m1", { email: null, telefone: null });
      const { mensagemId } = await t.mensageiro.enfileirar(
        t.aviso({ membroUsuarioId: "m1" }, { tipo: "alerta", preferencia: "email" }),
      );
      expect((await t.repo.obter(mensagemId))?.canal).toBe("email");
    });
  });

  it("telefone avulso (teste) leva o número só na fila, nunca na tabela", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(
      t.aviso({ telefoneTeste: "+5521999998888" }, { tipo: "teste", preferencia: "whatsapp" }),
    );
    expect(t.fila.itens[0]?.mensagem).toEqual({
      mensagemId,
      preferencia: "whatsapp",
      telefone: "+5521999998888",
    });
    expect(JSON.stringify(await t.repo.obter(mensagemId))).not.toContain("999998888");
  });

  it("contato que não existe mais é erro de quem chamou", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    await expect(
      t.mensageiro.enfileirar(t.aviso({ contatoId: "cccccccc-cccc-4ccc-8ccc-999999999999" })),
    ).rejects.toThrow();
  });

  it("contato de outro escritório não é encontrado", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const deOutro = t.novoContato({}, OUTRO_ESCRITORIO);
    await expect(t.mensageiro.enfileirar(t.aviso({ contatoId: deOutro }))).rejects.toThrow();
  });
});
