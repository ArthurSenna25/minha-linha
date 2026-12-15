import { describe, expect, it } from "vitest";
import { mensagemDoMicrofone } from "./gravador";

describe("mensagemDoMicrofone", () => {
  it("bloqueado: diz onde liberar e oferece o gravador do celular", () => {
    const m = mensagemDoMicrofone(new DOMException("x", "NotAllowedError"));
    expect(m).toMatch(/bloqueado/);
    expect(m).toMatch(/Permissões/);
    expect(m).toMatch(/gravador do celular/);
  });
  it("sem microfone, microfone em uso e erro desconhecido têm mensagens próprias", () => {
    expect(mensagemDoMicrofone(new DOMException("x", "NotFoundError"))).toMatch(/não achou um microfone/);
    expect(mensagemDoMicrofone(new DOMException("x", "NotReadableError"))).toMatch(/Outro app/);
    expect(mensagemDoMicrofone(new Error("?"))).toMatch(/Não consegui usar o microfone/);
  });
});
