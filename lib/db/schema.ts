/**
 * Schema do banco (Supabase Postgres) — PLANO-MESTRE §6.
 * Regras: RLS ligado em TODAS as tabelas e nenhuma policy: só o servidor
 * (conexão do banco) acessa. Datas em UTC (timestamptz). Ids das tabelas do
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
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const agora = (nome: string) => timestamp(nome, { withTimezone: true }).notNull().defaultNow();

export const appNavegacao = pgEnum("app_navegacao", ["waze", "maps"]);
export const statusLinha = pgEnum("status_linha", ["rascunho", "montada", "em_rota", "encerrada"]);
export const tipoParada = pgEnum("tipo_parada", ["entrega", "coleta"]);
export const statusParada = pgEnum("status_parada", ["pendente", "feita", "nao_deu", "pulada"]);
export const qualidadeGeo = pgEnum("qualidade_geo", ["exata", "aproximada", "confirmada_manual"]);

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
    createdAt: agora("criado_em").$defaultFn(() => new Date()),
    updatedAt: agora("atualizado_em").$defaultFn(() => new Date()).$onUpdate(() => new Date()),
  },
  (t) => [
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
    kmOtimizada: doublePrecision("km_otimizada"),
    minOrdemOriginal: integer("min_ordem_original"),
    minOtimizada: integer("min_otimizada"),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    encerradaEm: timestamp("encerrada_em", { withTimezone: true }),
  },
  (t) => [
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
    concluidaEm: timestamp("concluida_em", { withTimezone: true }),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("parada_linha_ordem_idx").on(t.linhaId, t.ordem),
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
