import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  escolherCanal,
  hashDoDestino,
  limitesDoDia,
  mascararEmail,
  mascararTelefone,
  proximoHorario,
  sortearIntervalo,
} from "./index.ts";

const SP = { janelaInicio: "08:00", janelaFim: "20:00", fuso: "America/Sao_Paulo" };
// São Paulo é UTC-3 o ano todo: 10:00 local é 13:00Z.
const z = (texto: string) => new Date(texto);

describe("mascararTelefone", () => {
  it("celular brasileiro fica +55 11 9••••-1234", () => {
    expect(mascararTelefone("+5511987651234")).toBe("+55 11 9••••-1234");
  });
  it("fixo brasileiro mantém o primeiro dígito do número", () => {
    expect(mascararTelefone("+551134567890")).toBe("+55 11 3••••-7890");
  });
  it("número de fora do Brasil só mostra o início do código e os 4 últimos", () => {
    expect(mascararTelefone("+14155550123")).toBe("+14 ••••-0123");
  });
  it("nunca devolve o número inteiro", () => {
    expect(mascararTelefone("+5521999998888")).not.toContain("99999");
  });
});

describe("mascararEmail", () => {
  it("mostra a primeira letra e o domínio", () => {
    expect(mascararEmail("Joao.Silva@Exemplo.com")).toBe("j•••@exemplo.com");
  });
});

describe("hashDoDestino", () => {
  const SEGREDO = "segredo-so-de-teste";
  it("é HMAC-SHA256 em hex minúsculo", () => {
    expect(hashDoDestino("+5511987651234", SEGREDO)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("e-mail não distingue maiúscula nem espaço nas pontas", () => {
    expect(hashDoDestino(" Ana@Exemplo.com ", SEGREDO)).toBe(
      hashDoDestino("ana@exemplo.com", SEGREDO),
    );
  });
  it("destinos diferentes dão hashes diferentes", () => {
    expect(hashDoDestino("+5511987651234", SEGREDO)).not.toBe(
      hashDoDestino("+5511987651235", SEGREDO),
    );
  });
  it("não é o SHA-256 puro: sem o segredo ninguém refaz o hash de um telefone", () => {
    const puro = createHash("sha256").update("+5511987651234").digest("hex");
    expect(hashDoDestino("+5511987651234", SEGREDO)).not.toBe(puro);
  });
  it("segredo diferente dá hash diferente", () => {
    expect(hashDoDestino("+5511987651234", "outro")).not.toBe(
      hashDoDestino("+5511987651234", SEGREDO),
    );
  });
  it("sem segredo é erro, para nunca cair num hash sem chave", () => {
    expect(() => hashDoDestino("+5511987651234", "")).toThrow();
  });
});

describe("escolherCanal", () => {
  const completo = { telefone: "+5511987651234", email: "a@b.com", canalPreferido: null } as const;

  it("auto, sem preferência do contato: WhatsApp quando conectado", () => {
    expect(escolherCanal(completo, "conectado", "auto")).toBe("whatsapp");
  });
  it("auto, com o número fora do ar: cai para o e-mail", () => {
    expect(escolherCanal(completo, "outro", "auto")).toBe("email");
  });
  it("auto respeita o canal preferido do contato", () => {
    expect(escolherCanal({ ...completo, canalPreferido: "email" }, "conectado", "auto")).toBe(
      "email",
    );
  });
  it("preferência pedida pela mensagem vale mais que a do contato", () => {
    expect(escolherCanal({ ...completo, canalPreferido: "email" }, "conectado", "whatsapp")).toBe(
      "whatsapp",
    );
    expect(escolherCanal({ ...completo, canalPreferido: "whatsapp" }, "conectado", "email")).toBe(
      "email",
    );
  });
  it("sem telefone vai por e-mail mesmo pedindo WhatsApp", () => {
    expect(escolherCanal({ ...completo, telefone: null }, "conectado", "whatsapp")).toBe("email");
  });
  it("pediu e-mail e não há e-mail: usa o WhatsApp se der", () => {
    expect(escolherCanal({ ...completo, email: null }, "conectado", "email")).toBe("whatsapp");
  });
  it("sem e-mail e com o número fora do ar não há canal", () => {
    expect(escolherCanal({ ...completo, email: null }, "outro", "auto")).toBeNull();
  });
  it("sem telefone nem e-mail não há canal", () => {
    expect(
      escolherCanal({ telefone: null, email: null, canalPreferido: null }, "conectado", "auto"),
    ).toBeNull();
  });
});

describe("proximoHorario", () => {
  it("dentro da janela e sem envio anterior sai agora", () => {
    const agora = z("2026-11-25T13:00:00Z");
    expect(proximoHorario(agora, SP, 0, 150, null)).toEqual(agora);
  });

  it("espera o intervalo desde o último envio", () => {
    const agora = z("2026-11-25T13:00:10Z");
    const ultimo = z("2026-11-25T13:00:00Z");
    expect(proximoHorario(agora, SP, 1, 150, ultimo)).toEqual(z("2026-11-25T13:00:20Z"));
  });

  it("intervalo já cumprido não atrasa nada", () => {
    const agora = z("2026-11-25T13:01:00Z");
    expect(proximoHorario(agora, SP, 1, 150, z("2026-11-25T13:00:00Z"))).toEqual(agora);
  });

  it("aceita um intervalo sorteado maior que o mínimo", () => {
    const agora = z("2026-11-25T13:00:10Z");
    const ultimo = z("2026-11-25T13:00:00Z");
    expect(proximoHorario(agora, SP, 1, 150, ultimo, 45)).toEqual(z("2026-11-25T13:00:45Z"));
  });

  it("dez mensagens seguidas saem com 20 a 45 s entre uma e outra", () => {
    const sorteios = [0, 0.99, 0.5, 0.1, 0.9, 0.3, 0.7, 0.2, 0.8, 0.4];
    let agora = z("2026-11-25T13:00:00Z");
    let ultimo: Date | null = null;
    const horarios: Date[] = [];
    sorteios.forEach((sorteio, enviadas) => {
      const quando = proximoHorario(agora, SP, enviadas, 150, ultimo, sortearIntervalo(sorteio));
      horarios.push(quando);
      ultimo = quando;
      agora = quando;
    });
    for (let i = 1; i < horarios.length; i++) {
      const segundos = (horarios[i]!.getTime() - horarios[i - 1]!.getTime()) / 1000;
      expect(segundos).toBeGreaterThanOrEqual(20);
      expect(segundos).toBeLessThanOrEqual(45);
    }
  });

  it("a 151ª do dia espera as 8h do dia seguinte", () => {
    const agora = z("2026-11-25T14:00:00Z"); // 11:00 local
    expect(proximoHorario(agora, SP, 150, 150, z("2026-11-25T13:59:00Z"))).toEqual(
      z("2026-11-26T11:00:00Z"),
    );
  });

  it("teto menor que 150 vale do mesmo jeito", () => {
    const agora = z("2026-11-25T14:00:00Z");
    expect(proximoHorario(agora, SP, 40, 40, null)).toEqual(z("2026-11-26T11:00:00Z"));
    expect(proximoHorario(agora, SP, 39, 40, null)).toEqual(agora);
  });

  it("às 20h01 espera as 8h do dia seguinte", () => {
    const agora = z("2026-11-25T23:01:00Z"); // 20:01 local
    expect(proximoHorario(agora, SP, 3, 150, null)).toEqual(z("2026-11-26T11:00:00Z"));
  });

  it("às 20h em ponto já está fora da janela", () => {
    expect(proximoHorario(z("2026-11-25T23:00:00Z"), SP, 0, 150, null)).toEqual(
      z("2026-11-26T11:00:00Z"),
    );
  });

  it("antes das 8h espera as 8h do mesmo dia", () => {
    const agora = z("2026-11-25T09:00:00Z"); // 06:00 local
    expect(proximoHorario(agora, SP, 0, 150, null)).toEqual(z("2026-11-25T11:00:00Z"));
  });

  it("o intervalo que empurra para depois das 20h vira o dia seguinte", () => {
    const agora = z("2026-11-25T22:59:50Z"); // 19:59:50 local
    const ultimo = z("2026-11-25T22:59:45Z");
    expect(proximoHorario(agora, SP, 10, 150, ultimo)).toEqual(z("2026-11-26T11:00:00Z"));
  });

  it("o dia é o do fuso do escritório, não o do UTC", () => {
    // 01:30Z do dia 26 ainda é 22:30 do dia 25 em São Paulo: fora da janela, espera as 8h do dia 26.
    expect(proximoHorario(z("2026-11-26T01:30:00Z"), SP, 0, 150, null)).toEqual(
      z("2026-11-26T11:00:00Z"),
    );
  });

  it("respeita outro fuso (Manaus, UTC-4) e outra janela", () => {
    const cfg = { janelaInicio: "09:00", janelaFim: "18:00", fuso: "America/Manaus" };
    expect(proximoHorario(z("2026-11-25T12:00:00Z"), cfg, 0, 150, null)).toEqual(
      z("2026-11-25T13:00:00Z"),
    );
    expect(proximoHorario(z("2026-11-25T22:30:00Z"), cfg, 0, 150, null)).toEqual(
      z("2026-11-26T13:00:00Z"),
    );
  });

  it("vira o mês", () => {
    expect(proximoHorario(z("2026-11-30T23:30:00Z"), SP, 0, 150, null)).toEqual(
      z("2026-12-01T11:00:00Z"),
    );
  });
});

describe("sortearIntervalo", () => {
  it("fica entre 20 e 45 segundos", () => {
    expect(sortearIntervalo(0)).toBe(20);
    expect(sortearIntervalo(0.999999)).toBe(45);
  });
});

describe("limitesDoDia", () => {
  it("vai da meia-noite local à seguinte, no fuso do escritório", () => {
    const { inicio, fim } = limitesDoDia(z("2026-11-25T14:00:00Z"), "America/Sao_Paulo");
    expect(inicio).toEqual(z("2026-11-25T03:00:00Z"));
    expect(fim).toEqual(z("2026-11-26T03:00:00Z"));
  });

  it("às 22h30 de São Paulo ainda é o dia local anterior ao do UTC", () => {
    const { inicio } = limitesDoDia(z("2026-11-26T01:30:00Z"), "America/Sao_Paulo");
    expect(inicio).toEqual(z("2026-11-25T03:00:00Z"));
  });
});
