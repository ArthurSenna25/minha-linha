import { describe, expect, it } from "vitest";
import { linkNavegacao } from "./navegar";

const ponto = { lat: -21.68, lng: -49.75, endereco: "Rua A, 1", cidade: "Lins" };
const semPonto = { lat: null, lng: null, endereco: "Rua A, 1", cidade: "Lins" };

describe("link de navegação", () => {
  it("Waze com ponto usa a coordenada e já começa a navegar", () => {
    expect(linkNavegacao("waze", ponto)).toBe("https://waze.com/ul?ll=-21.68,-49.75&navigate=yes");
  });
  it("Google Maps com ponto usa a coordenada de carro", () => {
    expect(linkNavegacao("maps", ponto)).toBe("https://www.google.com/maps/dir/?api=1&destination=-21.68,-49.75&travelmode=driving");
  });
  it("sem ponto manda o endereço escrito, codificado", () => {
    expect(linkNavegacao("waze", semPonto)).toBe("https://waze.com/ul?q=Rua%20A%2C%201%2C%20Lins&navigate=yes");
    expect(linkNavegacao("maps", semPonto)).toContain("destination=Rua%20A%2C%201%2C%20Lins");
  });
});
