import { describe, expect, it } from "vitest";
import {
  paraQueryString,
  qrExpirou,
  telefoneDoTeste,
  validarConfig,
  type FormularioDaConfig,
} from "./whatsapp";

const formulario = (extra: Partial<FormularioDaConfig> = {}): FormularioDaConfig => ({
  tetoDiario: "100",
  inicio: "08:00",
  fim: "20:00",
  respostaAutomatica: "Este número só envia avisos.",
  canalAtendimento: "",
  ...extra,
});

describe("validarConfig", () => {
  it("aceita o formulário certo e manda canal vazio como nulo", () => {
    expect(validarConfig(formulario())).toEqual({
      corpo: {
        tetoDiario: 100,
        janela: { inicio: "08:00", fim: "20:00" },
        respostaAutomatica: "Este número só envia avisos.",
        canalAtendimento: null,
      },
    });
  });

  it("recusa teto acima de 150 e teto vazio", () => {
    expect(validarConfig(formulario({ tetoDiario: "151" }))).toHaveProperty("erros.tetoDiario");
    expect(validarConfig(formulario({ tetoDiario: "" }))).toHaveProperty("erros.tetoDiario");
  });

  it("recusa janela com início depois do fim", () => {
    expect(validarConfig(formulario({ inicio: "21:00", fim: "08:00" }))).toHaveProperty(
      "erros.janela",
    );
  });

  it("recusa resposta automática vazia", () => {
    expect(validarConfig(formulario({ respostaAutomatica: "   " }))).toHaveProperty(
      "erros.respostaAutomatica",
    );
  });
});

describe("telefoneDoTeste", () => {
  it("converte para E.164 e recusa o que não é telefone", () => {
    expect(telefoneDoTeste("(11) 91234-5678")).toBe("+5511912345678");
    expect(telefoneDoTeste("+55 11 91234-5678")).toBe("+5511912345678");
    expect(telefoneDoTeste("abc")).toBeNull();
    expect(telefoneDoTeste("123")).toBeNull();
  });
});

describe("qrExpirou", () => {
  it("compara com a hora de expiração", () => {
    const qr = { qr: "data:image/png;base64,AAA", expiraEm: "2026-11-24T12:00:30.000Z" };
    expect(qrExpirou(qr, new Date("2026-11-24T12:00:00.000Z").getTime())).toBe(false);
    expect(qrExpirou(qr, new Date("2026-11-24T12:00:31.000Z").getTime())).toBe(true);
  });
});

describe("paraQueryString", () => {
  it("só leva o que foi escolhido e a página depois da primeira", () => {
    expect(paraQueryString({ pagina: 1 })).toBe("");
    expect(paraQueryString({ canal: "email", tipo: "teste", pagina: 3 })).toBe(
      "canal=email&tipo=teste&pagina=3",
    );
  });
});
