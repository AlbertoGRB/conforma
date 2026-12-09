import { describe, expect, it } from "vitest";
import { percentualDoUso, tetoAtingido } from "./uso";

describe("uso da IA", () => {
  it("calcula o percentual e trava em 100", () => {
    expect(percentualDoUso(500, 2000)).toBe(25);
    expect(percentualDoUso(2500, 2000)).toBe(100);
    expect(percentualDoUso(-1, 2000)).toBe(0);
  });

  it("o teto vale a partir do último texto", () => {
    expect(tetoAtingido(1999, 2000)).toBe(false);
    expect(tetoAtingido(2000, 2000)).toBe(true);
  });
});
