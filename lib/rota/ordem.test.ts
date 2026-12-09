import { describe, expect, it } from "vitest";
import { rotuloParada } from "./ordem";

describe("rotuloParada", () => {
  it("monta o rótulo com posição e total", () => {
    expect(rotuloParada(2, 5)).toBe("Parada 2 de 5");
  });
});
