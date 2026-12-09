import { describe, expect, it } from "vitest";
import { mascararChave } from "./index.ts";

describe("mascararChave", () => {
  it("deixa só reticências e os 6 últimos dígitos", () => {
    expect(mascararChave("35261100000000000199550010000000011000000010")).toBe("…000010");
  });

  it("não quebra com texto curto ou vazio", () => {
    expect(mascararChave("123")).toBe("…123");
    expect(mascararChave("")).toBe("…");
  });
});
