/**
 * Dados inventados para mostrar o painel do dono funcionando: três motoristas de exemplo sem senha (não entram no
 * app), seis meses de linhas, o dia de hoje pela metade, pendências e frota. Só para a empresa de teste e para os testes.
 * Tudo sai com `apagarExemplo` ou com `pnpm teste:apagar`.
 */
import { and, eq, inArray, isNotNull, notExists, sql } from "drizzle-orm";
import { emailInterno } from "@/lib/auth/regras";
import type { BancoPg } from "@/lib/db";
import { evento, linha, parada, resumoDia, servico, usoVeiculo, usuario, veiculo, vencimento, vinculo } from "@/lib/db/schema";
import { hojeEmBrasilia, somarDias } from "@/lib/painel/regras";

/** `quem` é o fim do usuário: em teste, cada projeto tem os seus. O primeiro assina as linhas, e é por ele que se acha o que é exemplo. */
export const contasDeExemplo = (sufixo = "") => [
  { usuario: `exemplo.sistema${sufixo}`, nome: "Sistema de Exemplo", dirige: false },
  { usuario: `exemplo.ana${sufixo}`, nome: "Ana Exemplo", dirige: true },
  { usuario: `exemplo.beto${sufixo}`, nome: "Beto Exemplo", dirige: true },
  { usuario: `exemplo.clara${sufixo}`, nome: "Clara Exemplo", dirige: true },
];
const FROTA = [
  { placa: "TST0A01", tipo: "Caminhão 3/4" },
  { placa: "TST0A02", tipo: "Toco" },
  { placa: "TST0A03", tipo: "Caminhão 3/4" },
  { placa: "TST0104", tipo: "Van" },
];
const CIDADES = [
  ["Lins", 0.03],
  ["Promissão", 0.05],
  ["Penápolis", 0.06],
  ["Getulina", 0.13],
  ["Guaiçara", 0.04],
  ["Cafelândia", 0.07],
] as const;
/** Por motorista, em que cidades ele costuma ir. */
const ROTAS = [[0, 4], [1, 2], [3, 0], [5, 2]];
const CLIENTES = ["Mercado Exemplo", "Farmácia Modelo", "Padaria Amostra", "Loja Demonstração", "Oficina Fictícia", "Papelaria Teste", "Ótica Ilustração", "Bazar Hipótese", "Agropecuária Molde", "Autopeças Ensaio"];
const RUAS = ["Rua das Flores", "Avenida Principal", "Rua Sete", "Rua do Comércio", "Travessa Azul", "Avenida Norte"];
const MOTIVOS = ["Fechado", "Fechado", "Fechado", "Cliente ausente", "Cliente ausente", "Endereço errado", "Recusou", "Sem tempo"];
const DIAS = 184;

/** Só o que o exemplo criou: as linhas assinadas por ele, os veículos com placa de exemplo e as datas dos motoristas. */
export async function apagarExemplo(db: BancoPg, empresaId: string, sufixo = "") {
  const contas = await db.select({ id: usuario.id }).from(usuario).where(inArray(usuario.username, contasDeExemplo(sufixo).map((c) => c.usuario)));
  const ids = contas.map((c) => c.id);
  if (ids.length) {
    await db.delete(linha).where(and(eq(linha.empresaId, empresaId), inArray(linha.criadaPor, ids)));
    await db.delete(vencimento).where(and(eq(vencimento.empresaId, empresaId), inArray(vencimento.usuarioId, ids)));
  }
  // A limpeza diária já pode ter virado em resumo os dias antigos do exemplo; sem isto, refazer contaria os mesmos dias duas vezes.
  await db.delete(resumoDia).where(eq(resumoDia.empresaId, empresaId));
  await db.delete(servico).where(and(eq(servico.empresaId, empresaId), notExists(db.select({ um: sql`1` }).from(parada).where(eq(parada.servicoId, servico.id)))));
  await db.delete(veiculo).where(and(eq(veiculo.empresaId, empresaId), inArray(veiculo.placa, FROTA.map((v) => v.placa))));
}

/** Refaz o exemplo a partir de hoje. As linhas que alguém montou de verdade na empresa ficam como estão. */
export async function encherDeExemplo(db: BancoPg, empresaId: string, { sufixo = "", agora = new Date() }: { sufixo?: string; agora?: Date } = {}) {
  await apagarExemplo(db, empresaId, sufixo);
  const contas = contasDeExemplo(sufixo);
  await db
    .insert(usuario)
    .values(contas.map((c) => ({ id: crypto.randomUUID(), name: c.nome, email: emailInterno(c.usuario), username: c.usuario, displayUsername: c.usuario })))
    .onConflictDoNothing();
  const achadas = await db.select({ id: usuario.id, usuario: usuario.username }).from(usuario).where(inArray(usuario.username, contas.map((c) => c.usuario)));
  const idDe = (u: string) => achadas.find((a) => a.usuario === u)!.id;
  const autor = idDe(contas[0].usuario);
  const jaSao = (await db.select({ id: vinculo.usuarioId }).from(vinculo).where(and(eq(vinculo.empresaId, empresaId), sql`${vinculo.ate} is null`))).map((v) => v.id);
  const entram = contas.filter((c) => c.dirige && !jaSao.includes(idDe(c.usuario)));
  if (entram.length) await db.insert(vinculo).values(entram.map((c) => ({ empresaId, usuarioId: idDe(c.usuario), papel: "motorista" as const })));
  const motoristas = contas.filter((c) => c.dirige).map((c) => idDe(c.usuario));

  // Sorteio sempre igual: o mesmo exemplo em todo lugar.
  let semente = 11;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const um = <T,>(l: readonly T[]) => l[Math.floor(sorte() * l.length)];
  const hoje = hojeEmBrasilia(agora);
  const instante = (data: string, minutos: number) => new Date(Date.parse(`${data}T00:00:00-03:00`) + minutos * 60_000);

  type P = typeof parada.$inferInsert & { id: string };
  /** O que falhou e sai de novo, por motorista: leva o mesmo serviço. */
  const voltam = motoristas.map((): P[] => []);
  const vezes = new Map<string, number>();
  let nota = 4000;
  const novaParada = (m: number): P => {
    const [cidade] = CIDADES[ROTAS[m][sorte() < 0.7 ? 0 : 1]];
    const id = crypto.randomUUID();
    const ate = sorte() < 0.12 ? um(["11:00", "14:00", "16:00"]) : null;
    const n = `NF ${nota++}`;
    return { id, servicoId: id, linhaId: "", tipo: sorte() < 0.3 ? "coleta" : "entrega", cliente: um(CLIENTES), endereco: `${um(RUAS)}, ${10 + Math.floor(sorte() * 900)}`, cidade, documento: n, volumes: 1 + Math.floor(sorte() * 8), textoOriginal: `${n} (exemplo)`, janelaFim: ate };
  };
  // Dois clientes que quase sempre estão fechados: é o tipo de coisa que a tela existe para mostrar.
  const dificil = (p: P) => (p.cliente === "Bazar Hipótese" && p.cidade === "Getulina") || (p.cliente === "Oficina Fictícia" && p.cidade === "Penápolis");

  for (let d = -DIAS; d <= 2; d++) {
    const data = somarDias(hoje, d);
    const semana = new Date(`${data}T12:00:00Z`).getUTCDay();
    if ((semana === 0 || (semana === 6 && d % 2)) && d !== 0) continue;
    const linhas: (typeof linha.$inferInsert & { id: string })[] = [];
    const paradas: P[] = [];
    const servicos: (typeof servico.$inferInsert)[] = [];
    const marcas: (typeof evento.$inferInsert)[] = [];
    motoristas.forEach((quem, m) => {
      const l = { id: crypto.randomUUID(), empresaId, usuarioId: quem, data, criadaPor: autor, enviadaPor: autor, enviadaEm: instante(data, 365 + m * 4), status: "encerrada" as "encerrada" | "em_rota" | "rascunho", encerradaEm: instante(data, 1050 + m * 9) as Date | null };
      const lista = [...voltam[m].splice(0), ...Array.from({ length: 11 + Math.floor(sorte() * 6) }, () => novaParada(m))];
      // Hoje: uma pessoa quase no fim, uma parada há mais de uma hora e uma que ainda não saiu.
      const quantas = d < 0 ? lista.length : d > 0 ? 0 : [lista.length - 3, Math.ceil(lista.length / 2), 0][m];
      if (d > 0 || (d === 0 && m === 2)) l.status = "rascunho";
      else if (d === 0 || (d >= -2 && m === 1)) l.status = "em_rota";
      if (l.status !== "encerrada") l.encerradaEm = null;
      linhas.push(l);
      if (l.status === "em_rota") marcas.push({ linhaId: l.id, tipo: "rota_iniciada", autorId: quem, criadoEm: d ? instante(data, 420) : new Date(agora.getTime() - 5 * 3_600_000) });
      lista.forEach((p, i) => {
        const nova = p.servicoId === p.id;
        const base = { ...p, linhaId: l.id, ordem: i };
        if (nova) servicos.push({ id: p.id, empresaId, criadoEm: l.enviadaEm, ...(d < -3 || (d < 0 && i % 9) ? { baixaEm: instante(data, 1080), baixaPor: autor } : {}) });
        if (i >= quantas) return void paradas.push(base);
        const ultimaHoje = m === 1 ? 74 : 9;
        const quando = d ? instante(data, 450 + i * 34 + Math.floor(sorte() * 20)) : new Date(agora.getTime() - (ultimaHoje + (quantas - 1 - i) * 17) * 60_000);
        const chance = dificil(p) ? 0.6 : CIDADES.find(([c]) => c === p.cidade)![1] * (d < -30 ? 1.25 : 1);
        const falhou = sorte() < chance || (d === 0 && i === 2);
        const esqueceu = !falhou && d < 0 && (l.status === "em_rota" ? i === lista.length - 1 : sorte() < 0.012);
        if (esqueceu) return void paradas.push(base);
        paradas.push({ ...base, status: falhou ? "nao_deu" : "feita", motivoNaoDeu: falhou ? (dificil(p) ? "Fechado" : um(MOTIVOS)) : null, concluidaEm: quando });
        if (d === 0) marcas.push({ linhaId: l.id, paradaId: p.id, tipo: falhou ? "nao_deu" : "feita", autorId: quem, criadoEm: quando });
        // Quase tudo sai de novo na linha seguinte da mesma pessoa; as mais recentes esperam uma decisão.
        const vez = (vezes.get(p.servicoId!) ?? 0) + 1;
        vezes.set(p.servicoId!, vez);
        if (falhou && d < 0 && vez < 3 && (d < -9 || sorte() < 0.7)) voltam[m].push({ ...p, id: crypto.randomUUID() });
      });
    });
    const entrou = await db.insert(linha).values(linhas).onConflictDoNothing().returning({ id: linha.id });
    const vale = new Set(entrou.map((x) => x.id));
    const minhas = paradas.filter((p) => vale.has(p.linhaId));
    if (!minhas.length) continue;
    await db.insert(servico).values(servicos.filter((s) => minhas.some((p) => p.servicoId === s.id)));
    await db.insert(parada).values(minhas);
    if (marcas.length) await db.insert(evento).values(marcas);
  }

  // Parada antiga que ninguém resolveu voltou para o remetente dois dias depois; das recentes, uma ficou na base.
  await db.execute(sql`update servico s set destino = 'remetente', destino_em = (u.data + 2) + time '18:00', destino_por = ${autor}
    from (select distinct on (p.servico_id) p.servico_id, p.status, l.data from parada p join linha l on l.id = p.linha_id
      where l.empresa_id = ${empresaId}::uuid and l.criada_por = ${autor} order by p.servico_id, p.tentativa desc) u
    where u.servico_id = s.id and u.status <> 'feita' and u.data < ${somarDias(hoje, -8)}::date`);
  await db.execute(sql`update servico set destino = 'base', destino_em = now() - interval '1 day', destino_por = ${autor} where id = (
    select p.servico_id from parada p join linha l on l.id = p.linha_id join servico s on s.id = p.servico_id
    where l.empresa_id = ${empresaId}::uuid and l.criada_por = ${autor} and p.status = 'nao_deu' and s.destino is null and l.data between ${somarDias(hoje, -6)}::date and ${somarDias(hoje, -1)}::date
      and not exists (select 1 from parada n where n.servico_id = p.servico_id and n.tentativa > p.tentativa) order by l.data limit 1)`);

  const veiculos = await db.insert(veiculo).values(FROTA.map((v, i) => ({ ...v, empresaId, situacao: i === 3 ? ("oficina" as const) : ("rodando" as const) }))).returning({ id: veiculo.id });
  await db.insert(usoVeiculo).values(motoristas.map((usuarioId, i) => ({ empresaId, usuarioId, veiculoId: veiculos[i].id, desde: instante(hoje, -90 * 1440) })));
  const vence = (n: number) => somarDias(hoje, n);
  await db.insert(vencimento).values([
    ...veiculos.flatMap((v, i) => [
      { empresaId, veiculoId: v.id, documento: "licenciamento" as const, vence: vence(120 + i * 40) },
      { empresaId, veiculoId: v.id, documento: "tacografo" as const, vence: vence(i === 1 ? 12 : 300 + i * 30) },
      { empresaId, veiculoId: v.id, documento: "seguro" as const, vence: vence(200 + i * 15) },
    ]),
    ...motoristas.flatMap((usuarioId, i) => [
      { empresaId, usuarioId, documento: "cnh" as const, vence: vence(i === 2 ? -3 : 500 + i * 200) },
      { empresaId, usuarioId, documento: "toxicologico" as const, vence: vence(i === 0 ? 21 : 260 + i * 90) },
    ]),
  ]);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(linha).where(and(eq(linha.empresaId, empresaId), eq(linha.criadaPor, autor), isNotNull(linha.enviadaEm)));
  return { linhas: Number(n), motoristas: motoristas.length };
}
