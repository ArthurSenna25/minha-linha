/**
 * O que o painel do dono lê (ADR-015). Tudo dentro de `comoUsuario()`: as funções `privado.*` da migração 0010
 * conferem o papel uma vez e devolvem só contas; dado de parada continua passando pelas políticas de sempre.
 */
import { eq, inArray, sql, type SQL } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { linha, parada, servico } from "@/lib/db/schema";
import { COLUNAS, outrasTentativas, paraPainel } from "@/lib/painel/painel";
import { somarDias } from "@/lib/painel/regras";
import { contasZeradas, doMotorista, juntarCidades, type Aberta, type Cliente, type Contas, type DoMotorista, type Periodo, type Resultado, type Sinais, type TipoParada } from "./regras";

/** postgres.js devolve a lista; o PGlite, um objeto com rows. */
async function linhasDe<T>(db: BancoPg, consulta: SQL): Promise<T[]> {
  const r: unknown = await db.execute(consulta);
  return (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];
}

/** null = não é o responsável. */
export async function lerSinais(db: BancoPg, empresaId: string, hoje: string, diasBaixa: number): Promise<Sinais | null> {
  const [r] = await linhasDe<{ s: Sinais }>(db, sql`select privado.sinais_do_dia(${empresaId}::uuid, ${hoje}::date, ${diasBaixa}) s`);
  return r?.s ?? null;
}

/** Tudo o que não foi feito e ainda pede alguém, até hoje. O que o motorista ainda pode fazer hoje fica de fora. */
export async function lerAbertas(db: BancoPg, empresaId: string, hoje: string): Promise<Aberta[]> {
  const ids = (await linhasDe<{ id: string }>(db, sql`select parada_id id from privado.pendencias(${empresaId}::uuid, ${somarDias(hoje, 1)}::date)`)).map((x) => x.id);
  if (!ids.length) return [];
  const destas = inArray(parada.id, ids);
  const linhas = await db
    .select({
      ...COLUNAS,
      data: linha.data,
      situacao: linha.status,
      motoristaId: linha.usuarioId,
      quem: sql<string>`coalesce(privado.nome_na_empresa(${empresaId}::uuid, ${linha.usuarioId}), 'outro motorista')`,
      naBaseDesde: sql<string | null>`to_char(${servico.destinoEm} at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')`,
    })
    .from(parada)
    .innerJoin(linha, eq(linha.id, parada.linhaId))
    .innerJoin(servico, eq(servico.id, parada.servicoId))
    .where(destas);
  const outras = linhas.some((l) => l.tentativa > 1) ? await outrasTentativas(db, empresaId, destas) : [];
  return linhas
    .filter((l) => l.data < hoje || l.destino || l.status === "nao_deu" || l.situacao === "encerrada")
    .map((l) => ({ ...paraPainel(l, outras), data: l.data, motoristaId: l.motoristaId, quem: l.quem, desde: l.naBaseDesde ?? l.data }))
    .sort((a, b) => b.tentativa - a.tentativa || (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0) || (a.id < b.id ? -1 : 1));
}

interface Soma {
  corte: number;
  atual: boolean;
  data: string | null;
  cidade: string | null;
  motivo: string | null;
  situacao: "feita" | "nao_deu" | "sem_marcar";
  n: number;
  comHorario: number;
  noHorario: number;
  resolvidas: number;
  dias: number;
}
const CORTE = { total: 7, dia: 3, cidade: 5, motivo: 6 } as const;
const CAMPO = { feita: "feitas", nao_deu: "naoDeu", sem_marcar: "semMarcar" } as const;

/** Os dois períodos de uma vez, já somados pelo banco: total, por dia, por cidade e por motivo. */
export async function lerResultado(db: BancoPg, empresaId: string, p: Pick<Periodo, "de" | "ate" | "antesDe" | "antesAte">, tipo: TipoParada | null): Promise<Resultado> {
  const somas = await linhasDe<Soma>(
    db,
    sql`select grouping(data, cidade, motivo) corte, atual, data::text, cidade, motivo, situacao, sum(n)::int n, sum(com_horario)::int "comHorario",
        sum(no_horario)::int "noHorario", sum(resolvidas)::int resolvidas, sum(dias_resolver)::int dias
      from (select *, data >= ${p.de}::date atual from privado.resultado_por_dia(${empresaId}::uuid, ${p.antesDe}::date, ${p.ate}::date)) r
      where (atual or data <= ${p.antesAte}::date) and (${tipo}::text is null or tipo::text = ${tipo})
      group by grouping sets ((atual, situacao), (atual, data, situacao), (atual, cidade, situacao), (atual, motivo, situacao))
      having atual or grouping(data, cidade, motivo) = 7
      order by data`,
  );
  const total = (atual: boolean) => {
    const c: Contas = contasZeradas();
    for (const s of somas) {
      if (s.corte !== CORTE.total || s.atual !== atual) continue;
      c[CAMPO[s.situacao]] += s.n;
      c.comHorario += s.comHorario;
      c.noHorario += s.noHorario;
      c.resolvidas += s.resolvidas;
      c.diasResolver += s.dias;
    }
    return c;
  };
  const dias = new Map<string, Resultado["dias"][number]>();
  for (const s of somas) {
    if (s.corte !== CORTE.dia || !s.data) continue;
    const d = dias.get(s.data) ?? { data: s.data, feitas: 0, naoDeu: 0, semMarcar: 0 };
    d[CAMPO[s.situacao]] += s.n;
    dias.set(s.data, d);
  }
  return {
    agora: total(true),
    antes: total(false),
    dias: [...dias.values()],
    motivos: somas.filter((s) => s.corte === CORTE.motivo && s.situacao === "nao_deu").map((s) => ({ motivo: s.motivo || "Outro motivo", n: s.n })).sort((a, b) => b.n - a.n),
    cidades: juntarCidades(somas.filter((s) => s.corte === CORTE.cidade && s.situacao !== "sem_marcar").map((s) => ({ cidade: s.cidade ?? "", feitas: s.situacao === "feita" ? s.n : 0, naoDeu: s.situacao === "nao_deu" ? s.n : 0 }))),
  };
}

export const lerClientes = (db: BancoPg, empresaId: string, p: Pick<Periodo, "de" | "ate">, tipo: TipoParada | null) =>
  linhasDe<Cliente>(db, sql`select cliente, cidade, visitas, perdidas from privado.clientes_que_falham(${empresaId}::uuid, ${p.de}::date, ${p.ate}::date, ${tipo}::tipo_parada)`);

/** Página de um motorista. null = nunca foi desta empresa, ou quem pergunta não cuida dela. */
export async function lerMotorista(db: BancoPg, empresaId: string, usuarioId: string, de: string, ate: string): Promise<{ nome: string; resultado: DoMotorista } | null> {
  const [m] = await linhasDe<{ nome: string | null }>(db, sql`select privado.nome_na_empresa(${empresaId}::uuid, ${usuarioId}) nome`);
  if (!m?.nome) return null;
  const r = await linhasDe<Parameters<typeof doMotorista>[0][number]>(db, sql`select dele, cidade, situacao, motivo, n from privado.resultado_do_motorista(${empresaId}::uuid, ${usuarioId}, ${de}::date, ${ate}::date)`);
  return { nome: m.nome, resultado: doMotorista(r) };
}
