import { describe, expect, it } from "vitest";
import { ipDoPedido, tentarEntrar } from "./entrar";
import { emailInterno, entrarSchema, MENSAGENS, novaContaSchema } from "./regras";

describe("regras de login", () => {
  it("normaliza o usuário e recusa acento/espaço no meio", () => {
    expect(entrarSchema.parse({ usuario: "  Joao.Silva ", senha: "x" }).usuario).toBe("joao.silva");
    expect(entrarSchema.safeParse({ usuario: "joão", senha: "x" }).success).toBe(false);
    expect(entrarSchema.safeParse({ usuario: "jo ao", senha: "x" }).success).toBe(false);
    expect(entrarSchema.safeParse({ usuario: "ab", senha: "x" }).success).toBe(false);
  });

  it("senha da conta nova tem de 12 a 128 caracteres", () => {
    expect(novaContaSchema.safeParse({ usuario: "ana", nome: "Ana", senha: "12345678901" }).success).toBe(false);
    expect(novaContaSchema.safeParse({ usuario: "ana", nome: "Ana", senha: "123456789012" }).success).toBe(true);
    expect(novaContaSchema.safeParse({ usuario: "ana", nome: "Ana", senha: "x".repeat(129) }).success).toBe(false);
  });

  it("e-mail interno usa domínio reservado .invalid", () => {
    expect(emailInterno("Ana")).toBe("ana@minha-linha.invalid");
  });

  it("mensagem de espera no singular e no plural", () => {
    expect(MENSAGENS.muitasTentativas(1)).toContain("1 minuto ");
    expect(MENSAGENS.muitasTentativas(15)).toContain("15 minutos");
  });

  it("IP vem do primeiro x-forwarded-for", () => {
    expect(ipDoPedido(new Headers({ "x-forwarded-for": "10.0.0.1, 10.0.0.2" }))).toBe("10.0.0.1");
    expect(ipDoPedido(new Headers({ "x-real-ip": "10.0.0.9" }))).toBe("10.0.0.9");
    expect(ipDoPedido(new Headers())).toBe("desconhecido");
  });

  it("dado faltando nem chega a contar tentativa nem a chamar o Better Auth", async () => {
    let chamadas = 0;
    const r = await tentarEntrar(
      { usuario: "", senha: "", ip: "1" },
      {
        limitador: { consumir: async () => (chamadas++, { ok: true, esperarSeg: 0 }) },
        autenticar: async () => void chamadas++,
        ehErroDeCredencial: () => true,
        ehContaBloqueada: () => false,
      },
    );
    expect(r).toMatchObject({ ok: false, motivo: "dado" });
    expect(chamadas).toBe(0);
  });

  it("erro que não é de senha (ex.: banco fora) vira mensagem de falha geral", async () => {
    const r = await tentarEntrar(
      { usuario: "ana", senha: "x", ip: "1" },
      {
        limitador: { consumir: async () => ({ ok: true, esperarSeg: 0 }) },
        autenticar: async () => {
          throw new Error("conexão recusada");
        },
        ehErroDeCredencial: () => false,
        ehContaBloqueada: () => false,
      },
    );
    expect(r).toMatchObject({ ok: false, motivo: "falha", erro: MENSAGENS.falhaGeral });
  });
});
