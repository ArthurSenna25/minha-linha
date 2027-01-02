/** O que a pessoa decide e leva dos próprios dados (ADR-016). Tudo por `comoUsuario()`: só sai o que já é dela. */
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { meuHistorico } from "@/lib/acesso/acesso";
import { NOME_PAPEL } from "@/lib/acesso/regras";
import type { BancoPg } from "@/lib/db";
import { empresa, enderecoSalvo, evento, linha, parada, usuario, vencimento, vinculo } from "@/lib/db/schema";
import { PRIVACIDADE_VERSAO } from "./regras";

/** "Entendi" no aviso. */
export const marcarLido = (db: BancoPg, eu: string) =>
  db.update(usuario).set({ privacidadeVersao: PRIVACIDADE_VERSAO, privacidadeEm: new Date() }).where(eq(usuario.id, eu));

/** Autoriza (ou deixa de autorizar) mandar a lista para a IA. Quem barra é /api/extrair. */
export const mudarIa = (db: BancoPg, eu: string, sim: boolean) =>
  db.update(usuario).set({ iaAceitaEm: sim ? new Date() : null }).where(eq(usuario.id, eu));

interface Quem {
  id: string;
  name: string;
  username?: string | null;
  createdAt: Date;
  privacidadeVersao?: number | null;
  privacidadeEm?: Date | null;
  iaAceitaEm?: Date | null;
}

/**
 * Cópia dos dados da pessoa. As linhas que ela montou vão inteiras; as da empresa vão só contadas,
 * porque cliente e endereço delas são da empresa (quem quiser pede a ela).
 */
export async function meusDados(db: BancoPg, u: Quem) {
  const [ajustes] = await db
    .select({ navegacao: usuario.appNavegacao, baseEndereco: usuario.baseEndereco, baseLat: usuario.baseLat, baseLng: usuario.baseLng })
    .from(usuario)
    .where(eq(usuario.id, u.id));
  const empresas = await db
    .select({ empresa: empresa.nome, papel: vinculo.papel, desde: vinculo.desde, ate: vinculo.ate })
    .from(vinculo)
    .leftJoin(empresa, eq(empresa.id, vinculo.empresaId))
    .where(eq(vinculo.usuarioId, u.id))
    .orderBy(asc(vinculo.desde));
  const proprias = await db
    .select({ id: linha.id, data: linha.data, situacao: linha.status, criadaEm: linha.criadaEm, encerradaEm: linha.encerradaEm })
    .from(linha)
    .where(and(eq(linha.usuarioId, u.id), isNull(linha.empresaId)))
    .orderBy(desc(linha.data));
  const ids = proprias.map((l) => l.id);
  const paradas = ids.length
    ? await db
        .select({
          linhaId: parada.linhaId,
          ordem: parada.ordem,
          tipo: parada.tipo,
          textoOriginal: parada.textoOriginal,
          cliente: parada.cliente,
          endereco: parada.endereco,
          cidade: parada.cidade,
          lat: parada.lat,
          lng: parada.lng,
          observacao: parada.observacao,
          volumes: parada.volumes,
          situacao: parada.status,
          motivo: parada.motivoNaoDeu,
          concluidaEm: parada.concluidaEm,
        })
        .from(parada)
        .where(inArray(parada.linhaId, ids))
        .orderBy(asc(parada.ordem))
    : [];
  const eventos = ids.length ? await db.select({ linhaId: evento.linhaId, tipo: evento.tipo, quando: evento.criadoEm }).from(evento).where(inArray(evento.linhaId, ids)).orderBy(asc(evento.criadoEm)) : [];
  const daEmpresa = await db
    .select({
      data: linha.data,
      empresa: empresa.nome,
      paradas: count(parada.id),
      feitas: sql<number>`count(*) filter (where ${parada.status} = 'feita')`.mapWith(Number),
      naoDeu: sql<number>`count(*) filter (where ${parada.status} = 'nao_deu')`.mapWith(Number),
    })
    .from(linha)
    .innerJoin(empresa, eq(empresa.id, linha.empresaId))
    .leftJoin(parada, eq(parada.linhaId, linha.id))
    .where(and(eq(linha.usuarioId, u.id), isNotNull(linha.empresaId), isNotNull(linha.enviadaEm)))
    .groupBy(linha.id, empresa.nome)
    .orderBy(desc(linha.data));
  return {
    conta: {
      nome: u.name,
      usuario: u.username ?? null,
      criadaEm: u.createdAt,
      avisoDePrivacidadeLido: u.privacidadeEm ? { versao: u.privacidadeVersao, em: u.privacidadeEm } : null,
      leituraPelaIaAutorizadaEm: u.iaAceitaEm ?? null,
      ...ajustes,
    },
    empresas: empresas.map((e) => ({ ...e, papel: NOME_PAPEL[e.papel] })),
    linhasQueEuMontei: proprias.map(({ id, ...l }) => ({
      ...l,
      paradas: paradas.filter((p) => p.linhaId === id).map((p) => ({ ...p, linhaId: undefined })),
      acontecimentos: eventos.filter((e) => e.linhaId === id).map((e) => ({ ...e, linhaId: undefined })),
    })),
    linhasDaEmpresa: daEmpresa,
    enderecosConfirmados: await db
      .select({ apelido: enderecoSalvo.apelido, endereco: enderecoSalvo.textoNormalizado, lat: enderecoSalvo.lat, lng: enderecoSalvo.lng, em: enderecoSalvo.criadoEm })
      .from(enderecoSalvo)
      .where(eq(enderecoSalvo.usuarioId, u.id)),
    vencimentos: await db.select({ documento: vencimento.documento, vence: vencimento.vence }).from(vencimento).where(eq(vencimento.usuarioId, u.id)),
    historicoDaConta: await meuHistorico(db, 500),
    observacao: "As linhas da empresa aparecem só contadas: clientes e endereços delas são da empresa. Para esses dados e para o veículo que esteve com você, peça a ela.",
  };
}
