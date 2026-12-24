/**
 * Schema do banco (Supabase Postgres) — PLANO-MESTRE §6.
 * Regras: RLS ligado em TODAS as tabelas. As de dado do motorista têm política só para
 * `app_web`, o papel que o app assume em `comoUsuario()`; as do login não têm nenhuma
 * (só a conexão do servidor lê). Tabela nova nasce sem acesso para `app_web`: dar o
 * GRANT na migração é decisão explícita. Datas em UTC (timestamptz). Ids das tabelas do
 * Better Auth são texto (a lib gera); as nossas usam uuid.
 * Os nomes de propriedade das 4 tabelas do Better Auth seguem o que a lib
 * espera (name, email, emailVerified...); no banco as colunas são snake_case.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgPolicy,
  pgRole,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const agora = (nome: string) => timestamp(nome, { withTimezone: true }).notNull().defaultNow();

/** Criado na migração 0005; aqui só para as políticas apontarem para ele. */
export const appWeb = pgRole("app_web").existing();
/** Quem está usando, informado por `comoUsuario()`. Sem isso é nulo e nenhuma linha aparece. */
const EU = sql`(select current_setting('app.usuario_id', true))`;
const doDono = (nome: string, regra: ReturnType<typeof sql>) => pgPolicy(nome, { for: "all", to: appWeb, using: regra, withCheck: regra });

export const appNavegacao = pgEnum("app_navegacao", ["waze", "maps"]);
export const statusLinha = pgEnum("status_linha", ["rascunho", "montada", "em_rota", "encerrada"]);
export const tipoParada = pgEnum("tipo_parada", ["entrega", "coleta"]);
export const statusParada = pgEnum("status_parada", ["pendente", "feita", "nao_deu", "pulada"]);
export const qualidadeGeo = pgEnum("qualidade_geo", ["exata", "aproximada", "confirmada_manual"]);
export const tipoEventoSeguranca = pgEnum("tipo_evento_seguranca", [
  "entrou",
  "entrada_recusada",
  "entrada_limitada",
  "entrada_bloqueada",
  "saiu",
  "saiu_de_todos",
  "senha_trocada",
  "senha_recusada",
  "senha_redefinida",
  "conta_bloqueada",
  "conta_desbloqueada",
]);

// ---------- Better Auth ----------

export const usuario = pgTable(
  "usuario",
  {
    id: text().primaryKey(),
    name: text("nome").notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean("email_verificado").notNull().default(false),
    image: text("imagem"),
    username: text("usuario").unique(),
    displayUsername: text("usuario_exibicao"),
    appNavegacao: appNavegacao("app_navegacao").notNull().default("waze"),
    baseLat: doublePrecision("base_lat"),
    baseLng: doublePrecision("base_lng"),
    baseEndereco: text("base_endereco"),
    /** Preenchido = conta bloqueada: não entra e as sessões abertas deixam de valer. */
    bloqueadoEm: timestamp("bloqueado_em", { withTimezone: true }),
    createdAt: agora("criado_em").$defaultFn(() => new Date()),
    updatedAt: agora("atualizado_em").$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (t) => [
    doDono("usuario_eu", sql`${t.id} = ${EU}`),
    check("usuario_base_lat", sql`${t.baseLat} is null or ${t.baseLat} between -90 and 90`),
    check("usuario_base_lng", sql`${t.baseLng} is null or ${t.baseLng} between -180 and 180`),
  ],
).enableRLS();

export const sessao = pgTable(
  "sessao",
  {
    id: text().primaryKey(),
    expiresAt: timestamp("expira_em", { withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt: agora("criado_em").$defaultFn(() => new Date()),
    updatedAt: agora("atualizado_em").$defaultFn(() => new Date()).$onUpdate(() => new Date()),
    ipAddress: text("ip"),
    userAgent: text("user_agent"),
    userId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
  },
  (t) => [index("sessao_usuario_idx").on(t.userId)],
).enableRLS();

export const conta = pgTable(
  "conta",
  {
    id: text().primaryKey(),
    accountId: text("conta_id").notNull(),
    providerId: text("provedor_id").notNull(),
    userId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expira_em", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expira_em", { withTimezone: true }),
    scope: text("escopo"),
    password: text("senha_hash"),
    createdAt: agora("criado_em").$defaultFn(() => new Date()),
    updatedAt: agora("atualizado_em").$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (t) => [index("conta_usuario_idx").on(t.userId)],
).enableRLS();

export const verificacao = pgTable(
  "verificacao",
  {
    id: text().primaryKey(),
    identifier: text("identificador").notNull(),
    value: text("valor").notNull(),
    expiresAt: timestamp("expira_em", { withTimezone: true }).notNull(),
    createdAt: agora("criado_em").$defaultFn(() => new Date()),
    updatedAt: agora("atualizado_em").$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (t) => [index("verificacao_identificador_idx").on(t.identifier)],
).enableRLS();

// ---------- Domínio ----------

export const linha = pgTable(
  "linha",
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    data: date().notNull(),
    status: statusLinha().notNull().default("rascunho"),
    origemLat: doublePrecision("origem_lat"),
    origemLng: doublePrecision("origem_lng"),
    destinoLat: doublePrecision("destino_lat"),
    destinoLng: doublePrecision("destino_lng"),
    kmOrdemOriginal: doublePrecision("km_ordem_original"),
    // km_* e min_* sem uso desde a ADR-008 (não há mais ordem otimizada); ficam para não exigir migração.
    kmOtimizada: doublePrecision("km_otimizada"),
    minOrdemOriginal: integer("min_ordem_original"),
    minOtimizada: integer("min_otimizada"),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    encerradaEm: timestamp("encerrada_em", { withTimezone: true }),
    atualizadaEm: timestamp("atualizada_em", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    doDono("linha_do_dono", sql`${t.usuarioId} = ${EU}`),
    index("linha_usuario_data_idx").on(t.usuarioId, t.data),
    check("linha_km", sql`coalesce(${t.kmOrdemOriginal}, 0) >= 0 and coalesce(${t.kmOtimizada}, 0) >= 0`),
    check("linha_min", sql`coalesce(${t.minOrdemOriginal}, 0) >= 0 and coalesce(${t.minOtimizada}, 0) >= 0`),
  ],
).enableRLS();

export const parada = pgTable(
  "parada",
  {
    id: uuid().primaryKey().defaultRandom(),
    linhaId: uuid("linha_id")
      .notNull()
      .references(() => linha.id, { onDelete: "cascade" }),
    tipo: tipoParada().notNull(),
    textoOriginal: text("texto_original").notNull(),
    cliente: text(),
    // Endereço como o motorista conferiu (rua, número, bairro). O formatado vem do mapa (F4).
    endereco: text(),
    enderecoFormatado: text("endereco_formatado"),
    cidade: text(),
    placeId: text("place_id"),
    lat: doublePrecision(),
    lng: doublePrecision(),
    qualidadeGeo: qualidadeGeo("qualidade_geo"),
    observacao: text(),
    ordem: integer(),
    status: statusParada().notNull().default("pendente"),
    motivoNaoDeu: text("motivo_nao_deu"),
    // O motorista decide a ordem e muda quando quiser (o chefe pode pedir prioridade).
    prioridade: boolean().notNull().default(false),
    // Horário combinado (ex.: coleta só até 14h). Hora local do dia da linha (Brasília).
    janelaInicio: time("janela_inicio"),
    janelaFim: time("janela_fim"),
    concluidaEm: timestamp("concluida_em", { withTimezone: true }),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadaEm: timestamp("atualizada_em", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    doDono("parada_do_dono", sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.usuario_id = ${EU})`),
    index("parada_linha_ordem_idx").on(t.linhaId, t.ordem),
    check(
      "parada_janela",
      sql`${t.janelaInicio} is null or ${t.janelaFim} is null or ${t.janelaFim} > ${t.janelaInicio}`,
    ),
    check("parada_lat", sql`${t.lat} is null or ${t.lat} between -90 and 90`),
    check("parada_lng", sql`${t.lng} is null or ${t.lng} between -180 and 180`),
    check("parada_ordem", sql`${t.ordem} is null or ${t.ordem} >= 0`),
  ],
).enableRLS();

export const evento = pgTable(
  "evento",
  {
    id: uuid().primaryKey().defaultRandom(),
    linhaId: uuid("linha_id")
      .notNull()
      .references(() => linha.id, { onDelete: "cascade" }),
    paradaId: uuid("parada_id").references(() => parada.id, { onDelete: "set null" }),
    tipo: text().notNull(),
    payload: jsonb(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    doDono("evento_do_dono", sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.usuario_id = ${EU})`),
    index("evento_linha_idx").on(t.linhaId, t.criadoEm),
    index("evento_parada_idx").on(t.paradaId),
  ],
).enableRLS();

export const enderecoSalvo = pgTable(
  "endereco_salvo",
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    apelido: text().notNull(),
    textoNormalizado: text("texto_normalizado").notNull(),
    placeId: text("place_id"),
    // Só quando confirmados pelo motorista (ADR-007).
    lat: doublePrecision().notNull(),
    lng: doublePrecision().notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    doDono("endereco_salvo_do_dono", sql`${t.usuarioId} = ${EU}`),
    uniqueIndex("endereco_salvo_usuario_texto_uq").on(t.usuarioId, t.textoNormalizado),
    check("endereco_salvo_lat", sql`${t.lat} between -90 and 90`),
    check("endereco_salvo_lng", sql`${t.lng} between -180 and 180`),
  ],
).enableRLS();

/** Reserva do limite de tentativas quando o Upstash não estiver configurado. */
export const limiteTentativa = pgTable(
  "limite_tentativa",
  {
    chave: text().primaryKey(),
    tentativas: integer().notNull().default(0),
    janelaInicio: timestamp("janela_inicio", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("limite_tentativa_positivo", sql`${t.tentativas} >= 0`)],
).enableRLS();

/**
 * Registro de segurança (quem entrou, quem trocou a senha...). O app só insere;
 * a faxina apaga depois de 6 meses. Nunca guarda senha, código de sessão, o
 * usuário digitado nem o IP em claro (só um HMAC, para reconhecer repetição).
 */
export const eventoSeguranca = pgTable(
  "evento_seguranca",
  {
    id: uuid().primaryKey().defaultRandom(),
    tipo: tipoEventoSeguranca().notNull(),
    usuarioId: text("usuario_id").references(() => usuario.id, { onDelete: "set null" }),
    ipHmac: text("ip_hmac"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("evento_seguranca_usuario_idx").on(t.usuarioId, t.criadoEm),
    index("evento_seguranca_criado_idx").on(t.criadoEm),
  ],
).enableRLS();

// ---------- Cota e cache dos mapas (custo zero garantido) ----------

/**
 * Cache de geocodificação: o mesmo texto de endereço não gasta crédito de
 * novo. Global (não por usuário) de propósito: quando houver mais motoristas,
 * endereços repetidos entre eles também economizam. Ponto confirmado pelo
 * motorista fica em endereco_salvo (por usuário).
 */
export const geoCache = pgTable(
  "geo_cache",
  {
    id: uuid().primaryKey().defaultRandom(),
    provedor: text().notNull(), // "geoapify" hoje; trocável (ADR-007)
    consultaNormalizada: text("consulta_normalizada").notNull(),
    enderecoFormatado: text("endereco_formatado"),
    cidade: text(),
    placeId: text("place_id"),
    lat: doublePrecision().notNull(),
    lng: doublePrecision().notNull(),
    qualidadeGeo: qualidadeGeo("qualidade_geo").notNull(),
    usos: integer().notNull().default(1),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    ultimoUsoEm: timestamp("ultimo_uso_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Compartilhado de propósito; não diz de quem é o endereço.
    doDono("geo_cache_de_todos", sql`true`),
    uniqueIndex("geo_cache_provedor_consulta_uq").on(t.provedor, t.consultaNormalizada),
    check("geo_cache_lat", sql`${t.lat} between -90 and 90`),
    check("geo_cache_lng", sql`${t.lng} between -180 and 180`),
  ],
).enableRLS();

/**
 * Créditos gastos por dia, provedor e usuário. A trava soma o dia inteiro
 * (todos os usuários) e corta bem antes do limite grátis; hoje 1 motorista
 * usa a cota toda, e o limite por usuário entra quando houver mais.
 * `dia` é o dia de Brasília; créditos com 2 casas (tile de mapa = 0,25).
 */
export const usoApi = pgTable(
  "uso_api",
  {
    dia: date().notNull(),
    provedor: text().notNull(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    creditos: numeric({ precision: 10, scale: 2 }).notNull().default("0"),
    chamadas: integer().notNull().default(0),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    doDono("uso_api_do_dono", sql`${t.usuarioId} = ${EU}`),
    primaryKey({ columns: [t.dia, t.provedor, t.usuarioId] }),
    index("uso_api_usuario_idx").on(t.usuarioId),
    check("uso_api_positivo", sql`${t.creditos} >= 0 and ${t.chamadas} >= 0`),
  ],
).enableRLS();
