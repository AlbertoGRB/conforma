import { describe, expect, it } from "vitest";
import { ErroEvolution } from "../../../web/adapters/evolution/cliente.ts";
import { ESCRITORIO, DONO } from "./testes/falsos.ts";
import {
  EMAIL_DO_CONTATO,
  montarModuloDeTeste,
  TELEFONE_DO_CONTATO,
  TEXTO_DO_AVISO,
} from "./testes/modulo.ts";

const contexto = (t: ReturnType<typeof montarModuloDeTeste>, tentativas = 1) => ({
  idMensagem: 1,
  tentativas,
  log: t.log,
});

describe("consumidor da fila mensagens", () => {
  it("envia pelo WhatsApp, guarda o id externo e marca como enviada", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    await t.esgotar();

    expect(t.whatsapp.enviados).toEqual([
      { instancia: "conforma-aaaa", telefone: TELEFONE_DO_CONTATO, texto: TEXTO_DO_AVISO },
    ]);
    expect(await t.repo.obter(mensagemId)).toMatchObject({
      canal: "whatsapp",
      situacao: "enviada",
      enviadaEm: t.relogio.agora,
    });
    expect(t.estado.idsExternos.get(mensagemId)).toBe("ext-1");
    expect(t.email.enviados).toHaveLength(0);
  });

  it.each(["suspensa", "cancelada"] as const)(
    "conta %s: o aviso ao cliente é descartado e nada sai",
    async (situacao) => {
      const t = montarModuloDeTeste();
      t.ligarNumero();
      t.estado.situacoesDaConta.set(ESCRITORIO, situacao);
      const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
      await t.esgotar();

      expect(t.whatsapp.enviados).toHaveLength(0);
      expect(t.email.enviados).toHaveLength(0);
      expect(await t.repo.obter(mensagemId)).toMatchObject({
        situacao: "descartada",
        erro: "conta_suspensa",
      });
    },
  );

  it("conta suspensa: o aviso de cobrança ao dono ainda sai", async () => {
    const t = montarModuloDeTeste();
    t.estado.situacoesDaConta.set(ESCRITORIO, "suspensa");
    t.estado.emailsDosMembros.set(DONO, "dono.sintetico@exemplo.test");
    await t.mensageiro.enfileirar(
      t.aviso({ membroUsuarioId: DONO }, { tipo: "alerta", preferencia: "email" }),
    );
    await t.esgotar();
    expect(t.email.enviados).toHaveLength(1);
  });

  it("dez mensagens saem com 20 a 45 s entre uma e outra", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const ids: string[] = [];
    for (let i = 0; i < 10; i++) {
      ids.push((await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }))).mensagemId);
    }
    await t.esgotar();

    const horas = (await Promise.all(ids.map((id) => t.repo.obter(id)))).map(
      (l) => l?.enviadaEm?.getTime() ?? 0,
    );
    expect(t.whatsapp.enviados).toHaveLength(10);
    for (let i = 1; i < horas.length; i++) {
      const segundos = ((horas[i] ?? 0) - (horas[i - 1] ?? 0)) / 1000;
      expect(segundos).toBeGreaterThanOrEqual(20);
      expect(segundos).toBeLessThanOrEqual(45);
    }
  });

  it("a mensagem acima do teto do dia espera as 8h do dia seguinte e então sai", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero({ tetoDiario: 1 });
    const contato = t.novoContato();
    await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    const segunda = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));

    await t.processar("mensagens"); // a primeira sai agora
    expect(t.whatsapp.enviados).toHaveLength(1);
    t.relogio.avancar(3600);
    await t.processar("mensagens");
    expect(t.whatsapp.enviados).toHaveLength(1);
    expect(await t.repo.obter(segunda.mensagemId)).toMatchObject({ situacao: "na_fila" });

    await t.esgotar();
    expect(t.relogio.agora).toEqual(new Date("2026-11-26T11:00:00Z"));
    expect(t.whatsapp.enviados).toHaveLength(2);
  });

  it("às 20h01 espera as 8h", async () => {
    const t = montarModuloDeTeste("2026-11-25T22:59:00Z");
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    t.relogio.avancar(120); // 20h01 local
    await t.processar("mensagens");
    expect(t.whatsapp.enviados).toHaveLength(0);
    expect((await t.repo.obter(mensagemId))?.agendadaPara).toEqual(
      new Date("2026-11-26T11:00:00Z"),
    );

    await t.esgotar();
    expect(t.relogio.agora).toEqual(new Date("2026-11-26T11:00:00Z"));
    expect(t.whatsapp.enviados).toHaveLength(1);
  });

  it("quem acorda fora da janela (o dono mudou o horário) é reagendado, sem gastar tentativa", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    t.estado.numeros.set(ESCRITORIO, { ...t.estado.numeros.get(ESCRITORIO)!, janelaFim: "09:00" });
    await t.processar("mensagens");
    expect(t.whatsapp.enviados).toHaveLength(0);
    expect(t.fila.itens).toHaveLength(1);
    expect(t.fila.itens[0]?.visivelEm).toBe(new Date("2026-11-26T11:00:00Z").getTime());
  });

  it("o intervalo mínimo também vale no envio, se dois horários caírem juntos", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const a = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    const b = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    await t.repo.atualizar(b.mensagemId, { agendadaPara: t.relogio.agora });
    t.fila.itens[1]!.visivelEm = t.relogio.agora.getTime();
    await t.processar("mensagens");
    await t.processar("mensagens");
    expect(t.whatsapp.enviados).toHaveLength(1);
    expect(await t.repo.obter(a.mensagemId)).toMatchObject({ situacao: "enviada" });
    expect(await t.repo.obter(b.mensagemId)).toMatchObject({ situacao: "na_fila" });
    expect(t.fila.itens).toHaveLength(1);
  });

  it("com o número desconectado o aviso sai por e-mail e o histórico mostra caiu para e-mail", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero({ situacao: "caiu" });
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    await t.esgotar();

    expect(t.whatsapp.enviados).toHaveLength(0);
    expect(t.email.enviados).toEqual([
      { para: EMAIL_DO_CONTATO, assunto: "Faltam notas", texto: TEXTO_DO_AVISO },
    ]);
    expect(await t.repo.obter(mensagemId)).toMatchObject({
      canal: "email",
      situacao: "caiu_para_email",
      erro: "whatsapp_fora_do_ar",
    });
  });

  it("número que caiu depois de enfileirar também cai para o e-mail na hora do envio", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    t.estado.numeros.get(ESCRITORIO)!.situacao = "caiu";
    await t.esgotar();
    expect(await t.repo.obter(mensagemId)).toMatchObject({
      canal: "email",
      situacao: "caiu_para_email",
    });
  });

  it("contato que prefere e-mail recebe por e-mail e a situação é enviada", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(
      t.aviso({ contatoId: t.novoContato({ canalPreferido: "email" }) }),
    );
    await t.esgotar();
    expect(await t.repo.obter(mensagemId)).toMatchObject({ canal: "email", situacao: "enviada" });
  });

  it("sem e-mail e com o número fora do ar a mensagem falha, com o motivo", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero({ situacao: "caiu" });
    const { mensagemId } = await t.mensageiro.enfileirar(
      t.aviso({ contatoId: t.novoContato({ email: null }) }),
    );
    await t.esgotar();
    expect(await t.repo.obter(mensagemId)).toMatchObject({ situacao: "falhou", erro: "sem_canal" });
  });

  it("contato sem telefone nem e-mail falha sem tentar nada", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(
      t.aviso({ contatoId: t.novoContato({ telefone: null, email: null }) }),
    );
    await t.esgotar();
    expect(await t.repo.obter(mensagemId)).toMatchObject({ situacao: "falhou", erro: "sem_canal" });
    expect(t.whatsapp.enviados).toHaveLength(0);
  });

  it("contato que desligou os avisos depois de enfileirar não recebe nada", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const contato = t.novoContato();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    t.estado.contatos.get(contato)!.recebeAvisos = false;
    await t.esgotar();
    expect(await t.repo.obter(mensagemId)).toMatchObject({ situacao: "descartada" });
    expect(t.whatsapp.enviados).toHaveLength(0);
    expect(t.email.enviados).toHaveLength(0);
  });

  it("mensagem de teste vai só por WhatsApp, para o número digitado", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(
      t.aviso({ telefoneTeste: "+5521999998888" }, { tipo: "teste", preferencia: "whatsapp" }),
    );
    await t.esgotar();
    expect(t.whatsapp.enviados[0]?.telefone).toBe("+5521999998888");
    expect(await t.repo.obter(mensagemId)).toMatchObject({ situacao: "enviada" });
  });

  it("mensagem de teste com o número fora do ar falha, sem e-mail", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero({ situacao: "caiu" });
    const { mensagemId } = await t.mensageiro.enfileirar(
      t.aviso({ telefoneTeste: "+5521999998888" }, { tipo: "teste", preferencia: "whatsapp" }),
    );
    await t.esgotar();
    expect(await t.repo.obter(mensagemId)).toMatchObject({ situacao: "falhou", erro: "sem_canal" });
  });

  describe("quando o WhatsApp falha no envio", () => {
    async function prepararEnvio() {
      const t = montarModuloDeTeste();
      t.ligarNumero();
      const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
      return { t, mensagemId, payload: { mensagemId, preferencia: "auto" as const } };
    }

    it("erro passageiro devolve a mensagem à fila para tentar de novo", async () => {
      const { t, payload } = await prepararEnvio();
      t.whatsapp.estado.falhaNoEnvio = new ErroEvolution("indisponivel", 502);
      await expect(
        t.consumidor("mensagens").processarBruto(payload, contexto(t, 1)),
      ).rejects.toMatchObject({ name: "ErroTemporario", esperaSegundos: 30 });
    });

    it("depois de 4 tentativas cai para o e-mail", async () => {
      const { t, mensagemId, payload } = await prepararEnvio();
      t.whatsapp.estado.falhaNoEnvio = new ErroEvolution("indisponivel");
      await t.consumidor("mensagens").processarBruto(payload, contexto(t, 4));
      expect(await t.repo.obter(mensagemId)).toMatchObject({
        canal: "email",
        situacao: "caiu_para_email",
        erro: "whatsapp_indisponivel",
      });
      expect(t.email.enviados).toHaveLength(1);
    });

    it("recusa permanente (número sem WhatsApp) cai para o e-mail, sem derrubar o número", async () => {
      const { t, mensagemId, payload } = await prepararEnvio();
      t.whatsapp.estado.falhaNoEnvio = new ErroEvolution("recusado", 400);
      await t.consumidor("mensagens").processarBruto(payload, contexto(t));
      expect(await t.repo.obter(mensagemId)).toMatchObject({ situacao: "caiu_para_email" });
      expect(t.estado.numeros.get(ESCRITORIO)?.situacao).toBe("conectado");
    });

    it("chave recusada marca o número como caído e alerta o dono", async () => {
      const { t, mensagemId, payload } = await prepararEnvio();
      t.estado.emailsDosMembros.set(DONO, "dono.sintetico@exemplo.test");
      t.whatsapp.estado.falhaNoEnvio = new ErroEvolution("nao_autorizado", 401);
      await t.consumidor("mensagens").processarBruto(payload, contexto(t));
      expect(await t.repo.obter(mensagemId)).toMatchObject({ situacao: "caiu_para_email" });
      expect(t.estado.numeros.get(ESCRITORIO)).toMatchObject({ situacao: "caiu" });
      const alertas = t.estado.mensagens.filter((m) => m.tipo === "alerta");
      expect(alertas).toHaveLength(1);
      expect(alertas[0]).toMatchObject({ membroUsuarioId: DONO, canal: "email" });
    });
  });

  describe("quando o e-mail falha", () => {
    it("tenta de novo e, esgotadas as tentativas, marca como falhou", async () => {
      const t = montarModuloDeTeste();
      t.ligarNumero({ situacao: "caiu" });
      const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
      t.email.estado.falha = new Error("smtp fora");
      const payload = { mensagemId, preferencia: "auto" as const };
      await expect(
        t.consumidor("mensagens").processarBruto(payload, contexto(t, 1)),
      ).rejects.toMatchObject({ name: "ErroTemporario" });
      await t.consumidor("mensagens").processarBruto(payload, contexto(t, 4));
      expect(await t.repo.obter(mensagemId)).toMatchObject({
        situacao: "falhou",
        erro: "email_falhou",
      });
    });
  });

  it("mensagem repetida na fila (já enviada) não sai de novo", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    const { mensagemId } = await t.mensageiro.enfileirar(t.aviso({ contatoId: t.novoContato() }));
    await t.esgotar();
    await t.consumidor("mensagens").processarBruto({ mensagemId }, contexto(t));
    expect(t.whatsapp.enviados).toHaveLength(1);
  });

  it("mensagem inválida na fila vai para o arquivo", async () => {
    const t = montarModuloDeTeste();
    expect(
      await t.consumidor("mensagens").processarBruto({ mensagemId: "x", extra: 1 }, contexto(t)),
    ).toBe("invalida");
  });
});
