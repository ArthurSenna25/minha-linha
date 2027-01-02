import { and, eq, inArray, isNull, ne, notInArray, or } from "drizzle-orm";
import { criarEmpresa } from "@/lib/acesso/acesso";
import type { Papel } from "@/lib/acesso/regras";
import type { BancoPg } from "@/lib/db";
import { empresa, eventoSeguranca, linha, linkAcesso, servico, usuario, vinculo } from "@/lib/db/schema";
import { contasDeExemplo, encherDeExemplo } from "@/lib/gestao/exemplo";
import type { Auth } from "./config";
import { criarAdministrador, criarConta } from "./conta";

export const EMPRESA_TESTE = "Empresa de Teste";

/** Nomes genéricos de propósito: nada aqui lembra uma pessoa ou empresa de verdade. */
export const CONTAS_TESTE: { usuario: string; nome: string; papel: Papel | null }[] = [
  { usuario: "teste.admin", nome: "Administrador de Teste", papel: null },
  { usuario: "teste.dono", nome: "Dono de Teste", papel: "responsavel" },
  { usuario: "teste.despachante", nome: "Despachante de Teste", papel: "despachante" },
  { usuario: "teste.motorista", nome: "Motorista de Teste", papel: "motorista" },
];
const NOMES = CONTAS_TESTE.map((c) => c.usuario);

/** Cria a empresa e as quatro contas já ligadas a ela. Se alguma já existir, para sem mexer em nada. */
export async function criarContasDeTeste(auth: Auth, db: BancoPg, senhas: Record<string, string>) {
  const falta = NOMES.filter((n) => !senhas[n]);
  if (falta.length) throw new Error(`Falta a senha de: ${falta.join(", ")}.`);
  const [ja] = await db.select({ u: usuario.username }).from(usuario).where(inArray(usuario.username, NOMES)).limit(1);
  if (ja) throw new Error(`Já existe a conta "${ja.u}". Apague as contas de teste antes.`);

  const ids: Record<string, string> = {};
  for (const c of CONTAS_TESTE) {
    const dados = { usuario: c.usuario, nome: c.nome, senha: senhas[c.usuario] };
    ids[c.usuario] = (c.papel ? await criarConta(auth, dados) : await criarAdministrador(auth, db, dados)).id;
  }
  await db.transaction(async (tx) => {
    const { id: empresaId } = await criarEmpresa(tx, ids["teste.admin"], EMPRESA_TESTE);
    await tx.insert(vinculo).values(
      CONTAS_TESTE.flatMap((c) => (c.papel ? [{ empresaId, usuarioId: ids[c.usuario], papel: c.papel, dadoPor: ids["teste.admin"] }] : [])),
    );
  });
}

/** Dados inventados na empresa de teste, para as telas do dono terem o que mostrar. Rodar de novo refaz a partir de hoje. */
export async function exemploNaEmpresaDeTeste(db: BancoPg) {
  const [e] = await db
    .select({ id: empresa.id })
    .from(empresa)
    .innerJoin(usuario, eq(usuario.id, empresa.criadaPor))
    .where(and(eq(empresa.nome, EMPRESA_TESTE), eq(usuario.username, "teste.admin")));
  if (!e) throw new Error("Não achei a empresa de teste. Rode antes: pnpm teste:criar.");
  return db.transaction((tx) => encherDeExemplo(tx, e.id));
}

/**
 * Apaga as contas de teste, as empresas criadas pelo administrador de teste e as linhas delas.
 * Para sem apagar nada se alguma conta de verdade estiver ligada a uma dessas empresas, ou se
 * uma conta de teste estiver ligada a uma empresa de verdade.
 */
export async function apagarContasDeTeste(db: BancoPg) {
  return db.transaction(async (tx) => {
    const contas = await tx.select({ id: usuario.id, usuario: usuario.username }).from(usuario).where(inArray(usuario.username, [...NOMES, ...contasDeExemplo().map((c) => c.usuario)]));
    if (!contas.length) return { contas: 0, empresas: 0 };
    const ids = contas.map((c) => c.id);
    const admin = contas.find((c) => c.usuario === "teste.admin")?.id;
    const empresas = admin ? (await tx.select({ id: empresa.id }).from(empresa).where(eq(empresa.criadaPor, admin))).map((e) => e.id) : [];

    const [deFora] = empresas.length
      ? await tx
          .select({ nome: empresa.nome })
          .from(vinculo)
          .innerJoin(empresa, eq(empresa.id, vinculo.empresaId))
          .where(and(inArray(vinculo.empresaId, empresas), notInArray(vinculo.usuarioId, ids)))
          .limit(1)
      : [];
    if (deFora) throw new Error(`A empresa "${deFora.nome}" tem gente que não é de teste. Nada foi apagado.`);
    const [emOutra] = await tx
      .select({ nome: empresa.nome })
      .from(vinculo)
      .innerJoin(empresa, eq(empresa.id, vinculo.empresaId))
      .where(and(inArray(vinculo.usuarioId, ids), or(isNull(empresa.criadaPor), ne(empresa.criadaPor, admin ?? ""))))
      .limit(1);
    if (emOutra) throw new Error(`Há conta de teste ligada à empresa "${emOutra.nome}", que não é de teste. Nada foi apagado.`);

    await tx.delete(eventoSeguranca).where(or(inArray(eventoSeguranca.usuarioId, ids), inArray(eventoSeguranca.atorId, ids)));
    if (empresas.length) {
      await tx.delete(eventoSeguranca).where(inArray(eventoSeguranca.empresaId, empresas));
      await tx.delete(linha).where(inArray(linha.empresaId, empresas)); // paradas e eventos vão junto
      await tx.delete(servico).where(inArray(servico.empresaId, empresas));
      await tx.delete(linkAcesso).where(inArray(linkAcesso.empresaId, empresas));
      await tx.delete(vinculo).where(inArray(vinculo.empresaId, empresas));
      await tx.delete(empresa).where(inArray(empresa.id, empresas));
    }
    await tx.delete(usuario).where(inArray(usuario.id, ids)); // senha, sessões e linhas próprias vão junto
    return { contas: ids.length, empresas: empresas.length };
  });
}
