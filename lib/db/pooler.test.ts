import { describe, expect, it } from "vitest";
import { urlDoPooler } from "./index";

describe("urlDoPooler", () => {
  it("troca a porta 5432 do pooler do Supabase pela 6543 (modo transaction)", () => {
    expect(urlDoPooler("postgresql://postgres.abc:senha@aws-0-sa-east-1.pooler.supabase.com:5432/postgres")).toBe(
      "postgresql://postgres.abc:senha@aws-0-sa-east-1.pooler.supabase.com:6543/postgres",
    );
  });
  it("não mexe em outro host nem na 6543", () => {
    const outro = "postgres://postgres:postgres@127.0.0.1:5544/postgres";
    expect(urlDoPooler(outro)).toBe(outro);
    const jaTransaction = "postgresql://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/postgres";
    expect(urlDoPooler(jaTransaction)).toBe(jaTransaction);
  });
  it("texto que não é URL volta igual", () => {
    expect(urlDoPooler("isto não é url")).toBe("isto não é url");
  });
});
