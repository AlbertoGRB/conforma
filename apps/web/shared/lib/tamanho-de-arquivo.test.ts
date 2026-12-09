import { describe, expect, it } from "vitest";
import { formatarTamanho } from "./tamanho-de-arquivo";

describe("formatarTamanho", () => {
  it("usa bytes, KB e MB", () => {
    expect(formatarTamanho(500)).toBe("500 bytes");
    expect(formatarTamanho(2048)).toBe("2 KB");
    expect(formatarTamanho(1.5 * 1024 * 1024)).toBe("1,5 MB");
  });
});
