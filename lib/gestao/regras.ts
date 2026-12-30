/** Painel do dono (ADR-015): contas, avisos e textos. Só funções puras; quem lê o banco é gestao.ts e frota.ts. */
import { z } from "zod";
import { diasDoPainel, maiuscula, nomeDoDia, paraResolver, plural, semanaEDia, situacaoNoFim, somarDias, type DiaPainel, type LinhaPainel, type ParadaPainel } from "@/lib/painel/regras";

/** Quando um caso do despachante sobe para o dono. Escolhas nossas, ainda não conferidas com um dono; ajustar fica para as regras da empresa. */
export const LIMITE = { minSemMarcar: 60, tentativas: 3, diasParada: 5, diasBaixa: 2, diasVencer: 30 } as const;

// ---------- Texto ----------

const NUM = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
export const numero = (n: number) => NUM.format(n);
export const porcento = (x: number | null) => (x === null ? "–" : `${NUM.format(x * 100)}%`);
/** "24/12", ou "24/12/2025" quando é de outro ano. */
export function diaCurto(data: string, hoje: string): string {
  const [a, m, d] = data.split("-");
  return `${Number(d)}/${Number(m)}${a === hoje.slice(0, 4) ? "" : `/${a}`}`;
}
export const haQuanto = (min: number) => (min < 1 ? "agora" : min < 60 ? `há ${min} min` : `há ${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`);
export const horaEmBrasilia = (agora = new Date()) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(agora);
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000);
/** Para juntar "Lins", "LINS" e "Promissao" escritos de jeitos diferentes. */
const chave = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

// ---------- Hoje ----------

export interface Sinais {
  /** Id da linha: minutos desde a última marca do motorista. */
  paradoHa: Record<string, number>;
  abertas: { data: string; motoristaId: string; quem: string; semMarcar: number }[];
  semBaixa: number;
  confirmar: number;
  responsaveis: number;
}

/** Parada que falhou e ainda pede alguém: sem destino, ou parada na base. */
export interface Aberta extends ParadaPainel {
  data: string;
  motoristaId: string;
  quem: string;
  /** Desde quando está parada (na base, desde que chegou lá). */
  desde: string;
}
export const doDono = (p: Pick<ParadaPainel, "tentativa">) => p.tentativa >= LIMITE.tentativas;

export function contarLinha(l: LinhaPainel) {
  const n = (s: ParadaPainel["status"]) => l.paradas.filter((p) => p.status === s).length;
  return { total: l.paradas.length, feitas: n("feita"), naoDeu: n("nao_deu"), voltam: n("pulada"), faltam: n("pendente") };
}
export function placar(dia: DiaPainel) {
  const t = { total: 0, feitas: 0, naoDeu: 0, voltam: 0, faltam: 0 };
  for (const m of dia.motoristas) {
    if (!m.linha?.enviadaAs) continue;
    const c = contarLinha(m.linha);
    for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += c[k];
  }
  return t;
}

export interface Aviso {
  id: string;
  /** Pede alguém agora; o resto é para a semana. */
  urgente: boolean;
  titulo: string;
  texto: string;
  /** Tela do app, já com a empresa. */
  abrir?: { rotulo: string; href: string };
  /** Mensagem pronta para o despachante. Sem cliente nem endereço: sai do app. */
  recado?: string;
}
export interface DadosDeHoje {
  empresaId: string;
  hoje: string;
  /** "14:20" em Brasília. */
  hora: string;
  dia: DiaPainel;
  sinais: Sinais;
  abertas: Aberta[];
  vencimentos: Vencimento[];
}

/** O que passou do limite, do mais urgente para o que pode esperar. Nada disto fica gravado: é contado na hora. */
export function avisosDeHoje({ empresaId, hoje, hora, dia, sinais, abertas, vencimentos }: DadosDeHoje): Aviso[] {
  const [gestao, painel] = [`/gestao/${empresaId}`, `/painel/${empresaId}`];
  const a: Aviso[] = [];
  const minhas = abertas.filter(doDono);
  if (minhas.length)
    a.push({
      id: `tentativas:${minhas.map((p) => p.id).join()}`,
      urgente: true,
      titulo: minhas.length === 1 ? `${minhas[0].tentativa}ª tentativa sem sucesso${minhas[0].cidade ? ` em ${minhas[0].cidade}` : ""}` : `${minhas.length} paradas já falharam ${LIMITE.tentativas} vezes ou mais`,
      texto: "Decida se tenta de novo, fica na base ou volta para o remetente.",
      abrir: { rotulo: "Decidir", href: `${gestao}/pendencias` },
    });
  for (const m of dia.motoristas) {
    const l = m.linha;
    if (!l?.enviadaAs || l.status === "encerrada") continue;
    const falta = (p: ParadaPainel) => p.status === "pendente" || p.status === "pulada";
    const tarde = l.paradas.flatMap((p, i) => (p.horarioAte && p.horarioAte < hora && falta(p) ? [{ p, n: i + 1 }] : []));
    const min = sinais.paradoHa[l.id];
    const parado = l.status === "em_rota" && min > LIMITE.minSemMarcar && l.paradas.some(falta);
    if (!parado && !tarde.length) continue;
    // Uma pessoa, um aviso: os dois motivos juntos são a mesma ligação.
    const [t] = tarde;
    const atraso =
      tarde.length === 1
        ? `a parada ${t.n}${t.p.cidade ? `, em ${t.p.cidade},` : ""} era até ${t.p.horarioAte} e ainda não foi marcada`
        : `as paradas ${new Intl.ListFormat("pt-BR").format(tarde.map((x) => String(x.n)))} passaram do horário combinado e ainda não foram marcadas`;
    const semMarca = `${m.nome} está ${haQuanto(min)} sem marcar parada`;
    a.push({
      id: `motorista:${l.id}:${parado ? "parado" : ""}:${tarde.map((x) => x.n).join()}`,
      urgente: true,
      titulo: parado ? semMarca : `${m.nome}: ${tarde.length === 1 ? "uma parada passou" : `${tarde.length} paradas passaram`} do horário combinado`,
      texto: [tarde.length ? `${maiuscula(atraso)}.` : "", parado ? "Pode ser falta de sinal ou parada demorada." : ""].filter(Boolean).join(" "),
      abrir: { rotulo: "Ver a linha", href: `${gestao}?m=${encodeURIComponent(m.id)}` },
      recado: `Oi! ${parado ? `${semMarca} no app. ${tarde.length ? `Além disso, ${atraso}. ` : ""}` : `Na linha de ${m.nome}, ${atraso}. `}Pode ligar para saber se está tudo bem?`,
    });
  }
  if (sinais.confirmar)
    a.push({
      id: `confirmar:${sinais.confirmar}`,
      urgente: true,
      titulo: sinais.confirmar === 1 ? "Uma pessoa aceitou o convite. É ela mesmo?" : `${sinais.confirmar} pessoas aceitaram o convite`,
      texto: "Enquanto ninguém confirmar, não veem nada da empresa.",
      abrir: { rotulo: "Conferir", href: `/pessoas/${empresaId}` },
    });

  const perto = vencimentosPerto(vencimentos, hoje);
  if (perto.length) {
    const vencido = perto[0].vence < hoje;
    const [v] = perto;
    a.push({
      id: `vence:${perto.map((x) => `${x.documento}${x.vence}`).join()}`,
      urgente: vencido,
      titulo: perto.length === 1 ? `${NOME_DOCUMENTO[v.documento]} de ${v.deQuem} ${quandoVence(v.vence, hoje)}` : `${perto.length} documentos vencidos ou perto de vencer`,
      texto: perto.length === 1 ? "Quando renovar, anote a data nova na Frota." : `Mais urgente: ${NOME_DOCUMENTO[v.documento]} de ${v.deQuem}, ${quandoVence(v.vence, hoje)}.`,
      abrir: { rotulo: "Ver os documentos", href: `${gestao}/frota` },
    });
  }
  for (const l of sinais.abertas)
    a.push({
      id: `aberta:${l.data}:${l.motoristaId}`,
      urgente: false,
      titulo: `A linha de ${l.quem}, ${nomeDoDia(l.data, hoje)}, não foi fechada`,
      texto: l.semMarcar ? `${plural(l.semMarcar, "parada ficou", "paradas ficaram")} sem marcar. Não ${l.semMarcar === 1 ? "conta" : "contam"} como feita${l.semMarcar === 1 ? "" : "s"}.` : "Todas as paradas foram marcadas; falta só fechar o dia.",
      abrir: { rotulo: "Ver o dia", href: `${painel}?v=fim&dia=${l.data}&m=${encodeURIComponent(l.motoristaId)}` },
      recado: `Oi! A linha de ${l.quem}, ${nomeDoDia(l.data, hoje)}, ficou sem fechar${l.semMarcar ? `, com ${plural(l.semMarcar, "parada", "paradas")} sem marcar` : ""}. Pode ver?`,
    });
  const velhas = abertas.filter((p) => !doDono(p) && diasEntre(p.desde, hoje) > LIMITE.diasParada);
  if (velhas.length)
    a.push({
      id: `velhas:${velhas.length}`,
      urgente: false,
      titulo: `${plural(velhas.length, "parada espera", "paradas esperam")} há mais de ${LIMITE.diasParada} dias`,
      texto: "Não foram feitas e ainda não saíram de novo nem voltaram para o remetente.",
      abrir: { rotulo: "Ver as pendências", href: `${gestao}/pendencias?ver=despachante` },
      recado: `Oi! Temos ${plural(velhas.length, "parada pendente", "paradas pendentes")} há mais de ${LIMITE.diasParada} dias. Pode ver o que dá para resolver hoje?`,
    });
  if (sinais.semBaixa)
    a.push({
      id: `baixa:${sinais.semBaixa}`,
      urgente: false,
      titulo: `${plural(sinais.semBaixa, "parada feita", "paradas feitas")} há mais de ${LIMITE.diasBaixa} dias sem baixa`,
      texto: "No app, ainda não aparecem como lançadas no sistema da empresa.",
      abrir: { rotulo: "Ver o fim do dia", href: `${painel}?v=fim` },
      recado: `Oi! Há ${plural(sinais.semBaixa, "parada feita", "paradas feitas")} há mais de ${LIMITE.diasBaixa} dias sem baixa no app. Pode conferir?`,
    });
  if (sinais.responsaveis === 1)
    a.push({
      id: "responsavel",
      urgente: false,
      titulo: "Só você é responsável pela empresa",
      texto: "Se você viajar ou perder o celular, ninguém consegue dar nem tirar acesso.",
      abrir: { rotulo: "Convidar um substituto", href: `/pessoas/${empresaId}` },
    });
  return a.sort((x, y) => Number(y.urgente) - Number(x.urgente));
}

// ---------- Resultados ----------

export interface Contas {
  feitas: number;
  naoDeu: number;
  semMarcar: number;
  comHorario: number;
  noHorario: number;
  resolvidas: number;
  diasResolver: number;
}
export const contasZeradas = (): Contas => ({ feitas: 0, naoDeu: 0, semMarcar: 0, comHorario: 0, noHorario: 0, resolvidas: 0, diasResolver: 0 });
export interface Resultado {
  agora: Contas;
  antes: Contas;
  dias: { data: string; feitas: number; naoDeu: number; semMarcar: number }[];
  motivos: { motivo: string; n: number }[];
  cidades: { cidade: string; feitas: number; naoDeu: number }[];
}
export interface Cliente {
  cliente: string;
  cidade: string;
  visitas: number;
  perdidas: number;
}
export type TipoParada = "entrega" | "coleta";

const divide = (a: number, b: number) => (b ? a / b : null);
/** Os quatro números. O que ficou sem marcar nunca conta como feito nem como viagem perdida: aparece à parte. */
export const indicadores = (c: Contas) => ({
  feitas: divide(c.feitas, c.feitas + c.naoDeu),
  perdidas: c.naoDeu,
  horario: divide(c.noHorario, c.comHorario),
  dias: divide(c.diasResolver, c.resolvidas),
});

export interface Mudanca {
  texto: string;
  /** null = igual ou sem comparação. */
  melhor: boolean | null;
}
/** Diferença para o período anterior. `pontos` = porcentagem. */
export function mudou(agora: number | null, antes: number | null, { maisEMelhor, pontos = false }: { maisEMelhor: boolean; pontos?: boolean }): Mudanca {
  if (agora === null || antes === null) return { texto: "Sem comparação ainda", melhor: null };
  const d = Math.round((agora - antes) * (pontos ? 1000 : 10)) / 10;
  if (!d) return { texto: "Igual ao período anterior", melhor: null };
  const melhor = d > 0 === maisEMelhor;
  return { texto: `${d > 0 ? "▲" : "▼"} ${numero(Math.abs(d))}${pontos ? (Math.abs(d) < 2 ? " ponto" : " pontos") : ""} (${melhor ? "melhor" : "pior"})`, melhor };
}

export interface Periodo {
  chave: string;
  de: string;
  ate: string;
  antesDe: string;
  antesAte: string;
  nome: string;
  compara: string;
}
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (m: string) => `${MESES[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`;
const somarMeses = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
const ultimoDia = (m: string) => somarDias(`${somarMeses(m, 1)}-01`, -1);
const DIAS = { "7": "Últimos 7 dias", "28": "Últimas 4 semanas", "91": "Últimos 3 meses" } as const;
export const PERIODOS = [
  { chave: "7", nome: "7 dias" },
  { chave: "28", nome: "4 semanas" },
  { chave: "91", nome: "3 meses" },
];
/** Do mês que está correndo (se já tem algum dia inteiro) até um ano atrás. */
export const mesesParaVer = (hoje: string) => Array.from({ length: 13 }, (_, i) => somarMeses(hoje.slice(0, 7), -i)).slice(hoje.endsWith("-01") ? 1 : 0);

/**
 * Sempre até ontem: a linha de hoje ainda está na rua. Os períodos em semanas inteiras comparam com os mesmos dias
 * da semana; o mês, com o anterior (o que está correndo, só até o mesmo dia).
 */
export function lerPeriodo(pedido: unknown, hoje: string): Periodo {
  const ontem = somarDias(hoje, -1);
  if (typeof pedido === "string" && mesesParaVer(hoje).includes(pedido)) {
    const antes = somarMeses(pedido, -1);
    const correndo = pedido === hoje.slice(0, 7);
    const [fim, fimAntes] = [ultimoDia(pedido), ultimoDia(antes)];
    const ate = correndo ? ontem : fim;
    const mesmoDia = `${antes}-${ate.slice(8)}`;
    return { chave: pedido, de: `${pedido}-01`, ate, antesDe: `${antes}-01`, antesAte: !correndo || ate === fim || mesmoDia > fimAntes ? fimAntes : mesmoDia, nome: maiuscula(nomeDoMes(pedido)), compara: correndo ? `o mesmo pedaço de ${nomeDoMes(antes)}` : nomeDoMes(antes) };
  }
  const c = typeof pedido === "string" && pedido in DIAS ? (pedido as keyof typeof DIAS) : "28";
  const n = Number(c);
  return { chave: c, de: somarDias(hoje, -n), ate: ontem, antesDe: somarDias(hoje, -2 * n), antesAte: somarDias(hoje, -n - 1), nome: DIAS[c], compara: c === "7" ? "os 7 dias antes" : c === "28" ? "as 4 semanas antes" : "os 3 meses antes" };
}

/** Barras do gráfico: um dia por barra, ou uma semana quando seriam barras demais para o celular. */
export function barras(dias: Resultado["dias"], hoje: string): { nome: string; feitas: number; naoDeu: number; semMarcar: number }[] {
  if (dias.length <= 31) return dias.map((d) => ({ ...d, nome: semanaEDia(d.data).replace(/^(...)[^,]*/, "$1") }));
  const por = new Map<string, { nome: string; feitas: number; naoDeu: number; semMarcar: number }>();
  for (const d of dias) {
    const segunda = somarDias(d.data, -((new Date(`${d.data}T12:00:00Z`).getUTCDay() + 6) % 7));
    const s = por.get(segunda) ?? { nome: `semana de ${diaCurto(segunda, hoje)}`, feitas: 0, naoDeu: 0, semMarcar: 0 };
    s.feitas += d.feitas;
    s.naoDeu += d.naoDeu;
    s.semMarcar += d.semMarcar;
    por.set(segunda, s);
  }
  return [...por.values()];
}

/** Soma quem é a mesma cidade escrita de jeitos diferentes; fica o nome mais usado. */
export function juntarCidades<T extends { cidade: string; feitas: number; naoDeu: number }>(linhas: T[]): { cidade: string; feitas: number; naoDeu: number }[] {
  const por = new Map<string, { cidade: string; feitas: number; naoDeu: number; maior: number }>();
  for (const l of linhas) {
    const k = chave(l.cidade);
    const c = por.get(k) ?? { cidade: l.cidade, feitas: 0, naoDeu: 0, maior: 0 };
    const n = l.feitas + l.naoDeu;
    if (n > c.maior) [c.cidade, c.maior] = [l.cidade, n];
    c.feitas += l.feitas;
    c.naoDeu += l.naoDeu;
    por.set(k, c);
  }
  return [...por.values()].map(({ cidade, feitas, naoDeu }) => ({ cidade: cidade || "Sem cidade", feitas, naoDeu }));
}
/** Onde mais se perde viagem primeiro. */
export const porPerdidas = <T extends { feitas: number; naoDeu: number }>(l: T[]) => [...l].sort((a, b) => b.naoDeu - a.naoDeu || b.feitas - a.feitas);

/** A frase do alto da tela: o que mais chama a atenção no período, sem culpar ninguém. */
export function manchete(r: Resultado, clientes: Cliente[]): string {
  const n = r.agora.naoDeu;
  if (!r.agora.feitas && !n) return "Resultados";
  if (!n) return "Nenhuma viagem perdida";
  const cl = clientes.slice(0, 5).reduce((s, c) => s + c.perdidas, 0);
  if (n >= 10 && cl / n >= 0.25) return `${plural(Math.min(clientes.length, 5), "cliente soma", "clientes somam")} ${porcento(cl / n)} das viagens perdidas`;
  const [m] = r.motivos;
  if (n >= 10 && m && m.motivo !== "Outro motivo" && m.n / n >= 0.35) return `“${m.motivo}” é o motivo de ${porcento(m.n / n)} das viagens perdidas`;
  return `${porcento(indicadores(r.agora).feitas)} feitas quando o caminhão foi`;
}

export interface DoMotorista {
  paradas: number;
  semMarcar: number;
  taxa: number | null;
  /** O que a equipe faria nas mesmas cidades, na mesma proporção. null = ninguém mais foi para lá. */
  equipe: number | null;
  /** Parte das paradas dele que tem com quem comparar. */
  comparadas: number;
  motivos: { motivo: string; n: number }[];
}
/** Compara igual com igual: quem pega a cidade com mais cliente fechado não aparece pior por isso. */
export function doMotorista(linhas: { dele: boolean; cidade: string; situacao: string; motivo: string; n: number }[]): DoMotorista {
  const conta = (dele: boolean) =>
    juntarCidades(linhas.filter((l) => l.dele === dele && l.situacao !== "sem_marcar").map((l) => ({ cidade: l.cidade, feitas: l.situacao === "feita" ? l.n : 0, naoDeu: l.situacao === "nao_deu" ? l.n : 0 })));
  const [dele, equipe] = [conta(true), conta(false)];
  let [feitas, total, esperado, comparadas] = [0, 0, 0, 0];
  for (const c of dele) {
    const n = c.feitas + c.naoDeu;
    feitas += c.feitas;
    total += n;
    const e = equipe.find((x) => chave(x.cidade) === chave(c.cidade));
    if (!e) continue;
    comparadas += n;
    esperado += (n * e.feitas) / (e.feitas + e.naoDeu);
  }
  const soma = (f: (l: (typeof linhas)[number]) => boolean) => linhas.reduce((s, l) => s + (l.dele && f(l) ? l.n : 0), 0);
  const motivos = new Map<string, number>();
  for (const l of linhas) if (l.dele && l.situacao === "nao_deu") motivos.set(l.motivo || "Sem motivo", (motivos.get(l.motivo || "Sem motivo") ?? 0) + l.n);
  return {
    paradas: soma(() => true),
    semMarcar: soma((l) => l.situacao === "sem_marcar"),
    taxa: divide(feitas, total),
    equipe: divide(esperado, comparadas),
    comparadas: total ? comparadas / total : 0,
    motivos: [...motivos].map(([motivo, n]) => ({ motivo, n })).sort((a, b) => b.n - a.n),
  };
}

// ---------- Frota ----------

export const DOCUMENTOS = { motorista: ["cnh", "toxicologico", "curso"], veiculo: ["licenciamento", "tacografo", "seguro", "revisao"] } as const;
export type Documento = (typeof DOCUMENTOS)[keyof typeof DOCUMENTOS][number];
export const NOME_DOCUMENTO: Record<Documento, string> = {
  cnh: "CNH",
  toxicologico: "Exame toxicológico",
  curso: "Curso obrigatório",
  licenciamento: "Licenciamento",
  tacografo: "Tacógrafo",
  seguro: "Seguro",
  revisao: "Revisão",
};
export interface Vencimento {
  documento: Documento;
  vence: string;
  veiculoId: string | null;
  usuarioId: string | null;
  /** Nome do motorista ou placa. */
  deQuem: string;
}
export interface Veiculo {
  id: string;
  placa: string;
  tipo: string;
  situacao: "rodando" | "oficina";
  motoristaId: string | null;
}
export interface Frota {
  veiculos: Veiculo[];
  motoristas: { id: string; nome: string }[];
  vencimentos: Vencimento[];
}

export function quandoVence(vence: string, hoje: string): string {
  const n = diasEntre(hoje, vence);
  if (n < 0) return `venceu há ${plural(-n, "dia", "dias")}`;
  return n === 0 ? "vence hoje" : n === 1 ? "vence amanhã" : `vence em ${n} dias`;
}
/** Vencidos e os que vencem dentro do limite, o mais urgente primeiro. */
export const vencimentosPerto = (v: Vencimento[], hoje: string, dias: number = LIMITE.diasVencer) => v.filter((x) => diasEntre(hoje, x.vence) <= dias).sort((a, b) => (a.vence < b.vence ? -1 : 1));
export const placaLimpa = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** "ABC1D23" ou "ABC-1234", como está na placa. */
export const placaNaTela = (p: string) => (/^[A-Z]{3}\d{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p);

const empresaId = z.uuid();
const data = z.union([z.literal(""), z.iso.date().refine((d) => d >= "2000-01-01" && d < "2100-01-01")]);
const pessoa = z.string().min(1).max(64);
export const veiculoSchema = z.object({
  empresaId,
  id: z.uuid().nullable(),
  placa: z.string().max(12).transform(placaLimpa).pipe(z.string().regex(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/)),
  tipo: z.string().trim().min(1).max(40),
  datas: z.object({ licenciamento: data, tacografo: data, seguro: data, revisao: data }),
});
export const datasMotoristaSchema = z.object({ empresaId, usuarioId: pessoa, datas: z.object({ cnh: data, toxicologico: data, curso: data }) });
export const darVeiculoSchema = z.object({ empresaId, veiculoId: z.uuid(), usuarioId: pessoa.nullable() });
export const situacaoVeiculoSchema = z.object({ empresaId, veiculoId: z.uuid(), situacao: z.enum(["rodando", "oficina", "saiu"]) });

// ---------- Relatórios ----------

/** Texto para o WhatsApp e planilha. O texto não leva telefone nem endereço de cliente: depois de copiado, sai do controle do app. */
export interface Relatorio {
  titulo: string;
  texto: string;
  arquivo: string;
  /** A planilha, que também aparece na tela e no papel. */
  titulos: string[];
  linhas: (string | number)[][];
}
const juntar = (...blocos: (string | false)[]) => blocos.filter(Boolean).join("\n\n");
const dataBr = (d: string) => d.split("-").reverse().join("/");

export function relatorioDoDia(dia: DiaPainel, hoje: string, hora: string): Relatorio {
  const com = dia.motoristas.filter((m) => m.linha?.enviadaAs);
  const t = placar(dia);
  const pendentes = com.reduce((n, m) => n + m.linha!.paradas.filter((p) => p.status !== "pendente" && p.status !== "pulada" && paraResolver(p)).length, 0);
  const deHoje = dia.data === hoje;
  const semMarcar = t.voltam + t.faltam;
  const titulo = `Fechamento de ${semanaEDia(dia.data)}`;
  return {
    titulo,
    texto: com.length
      ? juntar(
          titulo + (deHoje ? ` (até ${hora})` : ""),
          [
            `${t.feitas} de ${plural(t.total, "parada feita", "paradas feitas")}`,
            t.naoDeu ? plural(t.naoDeu, "não deu", "não deram") : "",
            semMarcar ? (deHoje ? plural(semMarcar, "ainda por fazer", "ainda por fazer") : `${semMarcar} sem marcar`) : "",
          ]
            .filter(Boolean)
            .join("\n"),
          com.map((m) => `${m.nome}: ${contarLinha(m.linha!).feitas} de ${m.linha!.paradas.length}, ${situacaoNoFim(m.linha!, dia.data, hoje).texto.toLowerCase()}`).join("\n"),
          !!pendentes && `Para resolver: ${plural(pendentes, "parada que não deu", "paradas que não deram")}`,
        )
      : `${titulo}\n\nNenhuma linha enviada.`,
    arquivo: `fechamento-${dia.data}`,
    titulos: ["Data", "Motorista", "Paradas", "Feitas", "Não deram", "Sem marcar", "Situação"],
    linhas: com.map((m) => {
        const c = contarLinha(m.linha!);
        return [dataBr(dia.data), m.nome, c.total, c.feitas, c.naoDeu, c.voltam + c.faltam, situacaoNoFim(m.linha!, dia.data, hoje).texto];
      }),
  };
}

export function relatorioDoPeriodo(r: Resultado, p: Periodo, hoje: string): Relatorio {
  const i = indicadores(r.agora);
  const c = r.agora;
  const total = c.feitas + c.naoDeu + c.semMarcar;
  return {
    titulo: `Resumo de ${diaCurto(p.de, hoje)} a ${diaCurto(p.ate, hoje)}`,
    texto: total
      ? juntar(
          `Resumo de ${diaCurto(p.de, hoje)} a ${diaCurto(p.ate, hoje)}`,
          [
            `${plural(total, "parada", "paradas")} em ${plural(r.dias.length, "dia de saída", "dias de saída")}`,
            `${porcento(i.feitas)} feitas quando o caminhão foi`,
            `${plural(i.perdidas, "viagem perdida", "viagens perdidas")}`,
            i.horario === null ? "" : `${porcento(i.horario)} no horário combinado`,
            i.dias === null ? "" : `${numero(i.dias)} ${i.dias < 2 ? "dia" : "dias"} em média até resolver`,
            c.semMarcar ? `${numero(c.semMarcar)} sem marcar` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          !!r.motivos.length && `Por que não deu:\n${r.motivos.map((m) => `${m.motivo}: ${m.n}`).join("\n")}`,
          r.cidades.some((x) => x.naoDeu) &&
            `Onde mais se perdeu viagem:\n${porPerdidas(r.cidades)
              .filter((x) => x.naoDeu)
              .slice(0, 5)
              .map((x) => `${x.cidade}: ${x.naoDeu} de ${x.feitas + x.naoDeu}`)
              .join("\n")}`,
        )
      : `Resumo de ${diaCurto(p.de, hoje)} a ${diaCurto(p.ate, hoje)}\n\nNenhuma linha enviada.`,
    arquivo: `resumo-${p.de}-a-${p.ate}`,
    titulos: ["Data", "Feitas", "Não deram", "Sem marcar", "Feitas quando o caminhão foi"],
    linhas: r.dias.map((d) => [dataBr(d.data), d.feitas, d.naoDeu, d.semMarcar, porcento(indicadores({ ...contasZeradas(), feitas: d.feitas, naoDeu: d.naoDeu }).feitas)]),
  };
}

const ultimoMotivo = (p: Aberta) => p.motivo || (p.status === "nao_deu" ? "não feita" : "ficou sem marcar");
export function relatorioDePendencias(abertas: Aberta[], hoje: string): Relatorio {
  return {
    titulo: "Pendências abertas",
    texto: juntar(
      `Paradas sem resolver em ${diaCurto(hoje, hoje)}`,
      abertas.map((p) => `${[p.documento, p.cliente, p.cidade].filter(Boolean).join(", ") || "Sem dados"}: ${plural(p.tentativa, "tentativa", "tentativas")}, última: ${ultimoMotivo(p).toLowerCase()}${p.destino === "base" ? " (na base)" : ""}`).join("\n") || "Nenhuma.",
    ),
    arquivo: `pendencias-${hoje}`,
    titulos: ["Nota ou conhecimento", "Tipo", "Cliente", "Cidade", "Tentativas", "Último motivo", "Última vez", "Com quem", "Onde está"],
    linhas: abertas.map((p) => [p.documento, p.tipo === "coleta" ? "Coleta" : "Entrega", p.cliente, p.cidade, p.tentativa, ultimoMotivo(p), dataBr(p.data), p.quem, p.destino === "base" ? (p.tipo === "coleta" ? "Ficou para depois" : "Na base") : "Sem destino"]),
  };
}

export function relatorioDeVencimentos(todos: Vencimento[], hoje: string): Relatorio {
  const perto = vencimentosPerto(todos, hoje);
  return {
    titulo: "Vencimentos",
    texto: juntar(`Vencidos ou vencendo em ${LIMITE.diasVencer} dias`, perto.map((v) => `${NOME_DOCUMENTO[v.documento]} de ${v.deQuem}: ${diaCurto(v.vence, hoje)}, ${quandoVence(v.vence, hoje)}`).join("\n") || "Nenhum."),
    arquivo: `vencimentos-${hoje}`,
    titulos: ["Documento", "De quem", "Vence em", "Situação"],
    linhas: vencimentosPerto(todos, hoje, Infinity).map((v) => [NOME_DOCUMENTO[v.documento], v.deQuem, dataBr(v.vence), quandoVence(v.vence, hoje)]),
  };
}

/** Dias em que dá para mandar a pendência de novo, para os botões. */
export const diasParaSair = diasDoPainel;
