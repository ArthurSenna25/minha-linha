import { afterEach, describe, expect, it, vi } from "vitest";
import { faxina } from "@/lib/auth/registro";
import { GET } from "./route";

vi.mock("@/lib/db", () => ({ getDb: () => "banco" }));
vi.mock("@/lib/auth/registro", () => ({ faxina: vi.fn(async () => true) }));
const chamar = async (authorization?: string) => (await GET(new Request("https://exemplo.test/api/faxina", { headers: authorization ? { authorization } : {} }))).status;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("faxina diária", () => {
  it("sem o segredo certo ninguém roda, nem quando ele não foi configurado", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(await chamar("Bearer ")).toBe(401);
    expect(await chamar("Bearer undefined")).toBe(401);
    vi.stubEnv("CRON_SECRET", "exemplo-de-segredo");
    expect(await chamar()).toBe(401);
    expect(await chamar("Bearer outro")).toBe(401);
    expect(faxina).not.toHaveBeenCalled();
  });

  it("com o segredo, roda e avisa a Vercel se falhou", async () => {
    vi.stubEnv("CRON_SECRET", "exemplo-de-segredo");
    expect(await chamar("Bearer exemplo-de-segredo")).toBe(204);
    vi.mocked(faxina).mockResolvedValueOnce(false);
    expect(await chamar("Bearer exemplo-de-segredo")).toBe(500);
  });
});
