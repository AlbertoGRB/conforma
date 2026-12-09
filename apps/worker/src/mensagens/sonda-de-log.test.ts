import { serializarLog } from "@conforma/dominio/log";
import { describe, expect, it } from "vitest";
import { ErroEvolution } from "../../../web/adapters/evolution/cliente.ts";
import { DONO } from "./testes/falsos.ts";
import {
  EMAIL_DO_CONTATO,
  montarModuloDeTeste,
  TELEFONE_DO_CONTATO,
  TEXTO_DO_AVISO,
} from "./testes/modulo.ts";

/** Sonda: percorre os caminhos do módulo e confere que nenhuma linha de log tem telefone, e-mail ou texto. */
describe("log do módulo de mensagens", () => {
  it("nenhuma linha carrega telefone, e-mail nem texto de mensagem", async () => {
    const t = montarModuloDeTeste();
    t.ligarNumero();
    t.estado.emailsDosMembros.set(DONO, "dono.sintetico@exemplo.test");
    const contato = t.novoContato();
    const semWhatsapp = t.novoContato({ telefone: null });
    const desligado = t.novoContato({ recebeAvisos: false });

    await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    await t.mensageiro.enfileirar(t.aviso({ contatoId: semWhatsapp }));
    await t.mensageiro.enfileirar(t.aviso({ contatoId: desligado }));
    await t.mensageiro.enfileirar(
      t.aviso({ telefoneTeste: "+5521999998888" }, { tipo: "teste", preferencia: "whatsapp" }),
    );
    await t.esgotar();

    t.whatsapp.estado.falhaNoEnvio = new ErroEvolution("nao_autorizado", 401);
    await t.mensageiro.enfileirar(t.aviso({ contatoId: contato }));
    await t.esgotar();

    await t.fila.enviar("whatsapp_eventos", {
      tipo: "recebida",
      instancia: "conforma-aaaa",
      de: "+5511955554444",
      idEvento: "e1",
    });
    await t.fila.enviar("whatsapp_eventos", {
      tipo: "conexao",
      instancia: "conforma-aaaa",
      estado: "conectado",
      numero: "5511987651234",
      idEvento: "e2",
    });
    await t.esgotar("whatsapp_eventos");

    expect(t.linhasDeLog.length).toBeGreaterThan(5);
    const tudo = t.linhasDeLog.join("\n");
    for (const proibido of [
      TELEFONE_DO_CONTATO,
      "987651234",
      "999998888",
      "955554444",
      EMAIL_DO_CONTATO,
      "dono.sintetico",
      TEXTO_DO_AVISO,
      "Faltam 3 notas",
      "Este número só envia",
    ]) {
      expect(tudo).not.toContain(proibido);
    }
  });

  it("o redator do log apaga telefone e e-mail mesmo que alguém os ponha num campo", () => {
    const linha = serializarLog({
      evento: "x",
      motivo: `falhou para ${TELEFONE_DO_CONTATO} ${EMAIL_DO_CONTATO}`,
    });
    expect(linha).not.toContain("987651234");
    expect(linha).not.toContain(EMAIL_DO_CONTATO);
  });
});
