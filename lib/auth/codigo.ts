import { createHash, randomBytes } from "node:crypto";

/** Código de link (convite, senha nova): 32 bytes aleatórios. No banco fica só o hash. */
export const novoCodigo = () => randomBytes(32).toString("base64url");
export const hashDoCodigo = (codigo: string) => createHash("sha256").update(codigo).digest("hex");
