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
import type { Lugar } from "../linha/carga";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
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
  unique,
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
/** Onde ficou o que o motorista não fez e não vai para outra linha. */
export const destinoServico = pgEnum("destino_servico", ["base", "remetente"]);
export const papelEmpresa = pgEnum("papel_empresa", ["motorista", "despachante", "responsavel"]);
export const situacaoVeiculo = pgEnum("situacao_veiculo", ["rodando", "oficina"]);
/** Do que se guarda só a data em que vence: nunca número, arquivo ou resultado de exame. */
export const documentoVencimento = pgEnum("documento_vencimento", ["cnh", "toxicologico", "curso", "licenciamento", "tacografo", "seguro", "revisao"]);
export const situacaoResumo = pgEnum("situacao_resumo", ["feita", "nao_deu", "sem_marcar"]);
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
  "empresa_criada",
  "empresa_suspensa",
  "empresa_reativada",
  "convite_criado",
  "convite_cancelado",
  "convite_aceito",
  "acesso_confirmado",
  "acesso_recusado",
  "acesso_tirado",
  "papel_mudado",
  "link_senha_criado",
  "link_senha_usado",
  "segundo_codigo_ligado",
  "segundo_codigo_recusado",
  "codigo_reserva_usado",
  "segundo_codigo_tirado",
  "dados_baixados",
  "conta_excluida",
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
    /** Administrador do app: só cria e suspende empresas. Nasce por comando (`pnpm conta:admin`), nunca por tela. */
    administrador: boolean().notNull().default(false),
    /** A empresa só poderá gerar senha nova para conta que nasceu de um convite dela. */
    criadaPorConvite: boolean("criada_por_convite").notNull().default(false),
    /** Entra com senha e mais o código do aplicativo autenticador. Obrigatório para o administrador (ADR-016). */
    twoFactorEnabled: boolean("segundo_codigo").notNull().default(false),
    /** Só o dia, para a empresa enxergar acesso parado. */
    ultimoUsoEm: date("ultimo_uso_em"),
    /** Última versão do aviso de privacidade que a pessoa disse ter lido, e quando. */
    privacidadeVersao: integer("privacidade_versao").notNull().default(0),
    privacidadeEm: timestamp("privacidade_em", { withTimezone: true }),
    /** Autorizou mandar a lista para a IA. Vazio = não autorizou ou tirou a autorização. */
    iaAceitaEm: timestamp("ia_aceita_em", { withTimezone: true }),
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

/** Segredo do aplicativo autenticador e códigos de reserva, os dois cifrados pelo Better Auth. Só o login lê. */
export const segundoFator = pgTable(
  "segundo_fator",
  {
    id: text().primaryKey(),
    secret: text("segredo").notNull(),
    backupCodes: text("codigos_reserva").notNull(),
    userId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    verified: boolean("verificado").notNull().default(false),
    failedVerificationCount: integer("falhas").notNull().default(0),
    lockedUntil: timestamp("travado_ate", { withTimezone: true }),
  },
  (t) => [uniqueIndex("segundo_fator_usuario_uq").on(t.userId)],
).enableRLS();

/**
 * Link para criar senha nova: uso único, 1 hora, só o hash guardado. Ninguém lê nem escreve direto:
 * cria-se por `privado.criar_link_senha` (que confere quem pode) e só o login usa.
 */
export const linkSenha = pgTable(
  "link_senha",
  {
    id: uuid().primaryKey().defaultRandom(),
    codigoHash: text("codigo_hash").notNull().unique(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    /** Vazio = gerado pelo administrador do app. */
    empresaId: uuid("empresa_id").references(() => empresa.id, { onDelete: "cascade" }),
    criadoPor: text("criado_por")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    usadoEm: timestamp("usado_em", { withTimezone: true }),
  },
  (t) => [index("link_senha_usuario_idx").on(t.usuarioId)],
).enableRLS();

// ---------- Domínio ----------

type ColunaDaLinha = Record<"usuarioId" | "empresaId" | "enviadaEm", AnyPgColumn>;
/** Linha que a empresa enviou para quem está usando, e só enquanto ele dirige para ela. */
const minhaEnviada = (t: ColunaDaLinha) =>
  sql`${t.usuarioId} = ${EU} and ${t.empresaId} is not null and ${t.enviadaEm} is not null and privado.tenho_papel(${t.empresaId}, '{motorista}')`;
/** Quem está usando cuida das linhas desta empresa. */
const despacho = (empresaId: AnyPgColumn) => sql`${empresaId} is not null and privado.tenho_papel(${empresaId}, '{despachante,responsavel}')`;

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
    // Linha da empresa (ADR-012): vazio = linha própria do motorista, como sempre foi.
    empresaId: uuid("empresa_id").references(() => empresa.id, { onDelete: "restrict" }),
    criadaPor: text("criada_por").references(() => usuario.id, { onDelete: "set null" }),
    /** Vazio = rascunho do despachante: o motorista ainda não vê. */
    enviadaEm: timestamp("enviada_em", { withTimezone: true }),
    enviadaPor: text("enviada_por").references(() => usuario.id, { onDelete: "set null" }),
    /** O motorista tirou do celular dele. Para a empresa a linha continua. */
    escondidaEm: timestamp("escondida_em", { withTimezone: true }),
    atualizadaEm: timestamp("atualizada_em", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    doDono("linha_do_dono", sql`${t.usuarioId} = ${EU} and ${t.empresaId} is null`),
    // Motorista: só a que já foi enviada, e enquanto for da empresa. O que ele pode mudar nela: gatilho linha_da_empresa.
    pgPolicy("linha_enviada_ver", { for: "select", to: appWeb, using: minhaEnviada(t) }),
    pgPolicy("linha_enviada_marcar", { for: "update", to: appWeb, using: minhaEnviada(t), withCheck: minhaEnviada(t) }),
    // Quem despacha: vê tudo que a empresa montou; muda antes de o motorista começar e apaga só antes de enviar.
    pgPolicy("linha_empresa_ver", { for: "select", to: appWeb, using: despacho(t.empresaId) }),
    pgPolicy("linha_empresa_criar", {
      for: "insert",
      to: appWeb,
      withCheck: sql`${despacho(t.empresaId)} and ${t.enviadaEm} is null and ${t.criadaPor} = ${EU} and privado.dirige(${t.empresaId}, ${t.usuarioId})`,
    }),
    pgPolicy("linha_empresa_mudar", {
      for: "update",
      to: appWeb,
      // Enviada que o motorista ainda não começou pode ser trazida de volta (só isso: gatilho linha_da_empresa).
      using: sql`(${t.enviadaEm} is null or ${t.status} = 'rascunho') and ${despacho(t.empresaId)}`,
      withCheck: sql`${despacho(t.empresaId)} and (${t.enviadaEm} is null or (${t.enviadaPor} = ${EU} and privado.dirige(${t.empresaId}, ${t.usuarioId})))`,
    }),
    pgPolicy("linha_empresa_apagar", { for: "delete", to: appWeb, using: sql`${t.enviadaEm} is null and ${despacho(t.empresaId)}` }),
    index("linha_usuario_data_idx").on(t.usuarioId, t.data),
    // Uma linha da empresa por motorista por dia: dois despachantes juntos não criam duas.
    uniqueIndex("linha_empresa_dia_uq").on(t.empresaId, t.data, t.usuarioId).where(sql`${t.empresaId} is not null`),
    check(
      "linha_so_da_empresa",
      sql`${t.empresaId} is not null or (${t.criadaPor} is null and num_nonnulls(${t.enviadaEm}, ${t.enviadaPor}, ${t.escondidaEm}) = 0)`,
    ),
    // A empresa nunca recebe a saída nem a volta do motorista, nem por engano.
    check("linha_empresa_sem_base", sql`${t.empresaId} is null or num_nonnulls(${t.origemLat}, ${t.origemLng}, ${t.destinoLat}, ${t.destinoLng}) = 0`),
    check("linha_km", sql`coalesce(${t.kmOrdemOriginal}, 0) >= 0 and coalesce(${t.kmOtimizada}, 0) >= 0`),
    check("linha_min", sql`coalesce(${t.minOrdemOriginal}, 0) >= 0 and coalesce(${t.minOtimizada}, 0) >= 0`),
  ],
).enableRLS();

/** O mesmo que `despacho`, perguntado uma vez por consulta e não a cada linha: o serviço é lido aos milhares. */
const meuDespacho = (empresaId: AnyPgColumn) => sql`${empresaId} = any ((select privado.empresas_que_despacho())::uuid[])`;

/**
 * O serviço é da empresa (ADR-014): a entrega ou coleta em si, que pode precisar de mais de uma tentativa.
 * Cada tentativa é uma `parada`, na linha de um motorista. Aqui só fica o que não é de nenhuma tentativa:
 * para onde foi a pendência e a baixa. Cliente e endereço continuam só na parada. Nasce quando a linha é
 * enviada (gatilhos da migração 0009); quem e quando também é o banco que preenche.
 */
export const servico = pgTable(
  "servico",
  {
    id: uuid().primaryKey().defaultRandom(),
    empresaId: uuid("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "restrict" }),
    destino: destinoServico(),
    destinoEm: timestamp("destino_em", { withTimezone: true }),
    destinoPor: text("destino_por").references(() => usuario.id, { onDelete: "set null" }),
    /** Controle da empresa: "já lancei no sistema". O app não escreve no sistema dela. */
    baixaEm: timestamp("baixa_em", { withTimezone: true }),
    baixaPor: text("baixa_por").references(() => usuario.id, { onDelete: "set null" }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    pgPolicy("servico_ver", { for: "select", to: appWeb, using: meuDespacho(t.empresaId) }),
    pgPolicy("servico_resolver", { for: "update", to: appWeb, using: meuDespacho(t.empresaId), withCheck: meuDespacho(t.empresaId) }),
    index("servico_empresa_destino_idx").on(t.empresaId, t.destino),
    index("servico_criado_idx").on(t.criadoEm),
  ],
).enableRLS();

const DESPACHO_L = sql`l.empresa_id is not null and privado.tenho_papel(l.empresa_id, '{despachante,responsavel}')`;

export const parada = pgTable(
  "parada",
  {
    id: uuid().primaryKey().defaultRandom(),
    linhaId: uuid("linha_id")
      .notNull()
      .references(() => linha.id, { onDelete: "cascade" }),
    /** Só na linha da empresa: de qual serviço esta parada é uma tentativa. Vazio no rascunho, até enviar. */
    servicoId: uuid("servico_id").references(() => servico.id, { onDelete: "restrict" }),
    /** 1ª, 2ª... Quem conta é o banco (gatilho parada_servico). */
    tentativa: integer().notNull().default(1),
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
    /** Nota ou conhecimento, como a empresa mandou. */
    documento: text(),
    volumes: integer(),
    /** Onde está no caminhão ("fundo esquerda"). Também na linha da empresa quem diz é o motorista. */
    lugar: text().$type<Lugar>(),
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
    doDono("parada_do_dono", sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.usuario_id = ${EU} and l.empresa_id is null)`),
    // Nas subconsultas a política da `linha` também vale: só entra linha que a pessoa já pode ver.
    pgPolicy("parada_empresa_ver", { for: "select", to: appWeb, using: sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.empresa_id is not null)` }),
    // Motorista marca, acha no mapa e diz o lugar no caminhão; o resto é da empresa (gatilho parada_da_empresa).
    pgPolicy("parada_enviada_marcar", {
      for: "update",
      to: appWeb,
      using: sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.usuario_id = ${EU} and l.empresa_id is not null and l.enviada_em is not null)`,
      withCheck: sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.usuario_id = ${EU} and l.empresa_id is not null and l.enviada_em is not null)`,
    }),
    // Quem despacha acrescenta (com a linha na rua também, até o dia fechar) e só tira antes de enviar.
    pgPolicy("parada_empresa_criar", {
      for: "insert",
      to: appWeb,
      withCheck: sql`${t.status} = 'pendente' and ${t.concluidaEm} is null and exists (select 1 from linha l where l.id = ${t.linhaId} and l.status <> 'encerrada' and ${DESPACHO_L} and privado.dirige(l.empresa_id, l.usuario_id))`,
    }),
    pgPolicy("parada_empresa_apagar", {
      for: "delete",
      to: appWeb,
      using: sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.enviada_em is null and ${DESPACHO_L})`,
    }),
    index("parada_linha_ordem_idx").on(t.linhaId, t.ordem),
    // Toque repetido ou duas pessoas juntas: o mesmo serviço não vai para duas linhas de uma vez.
    uniqueIndex("parada_servico_tentativa_uq").on(t.servicoId, t.tentativa),
    // As pendências da empresa são poucas no meio de tudo o que já foi feito.
    index("parada_pendencia_idx").on(t.servicoId).where(sql`${t.servicoId} is not null and ${t.status} <> 'feita'`),
    check("parada_tentativa", sql`${t.tentativa} = 1 or (${t.tentativa} > 1 and ${t.servicoId} is not null)`),
    check(
      "parada_janela",
      sql`${t.janelaInicio} is null or ${t.janelaFim} is null or ${t.janelaFim} > ${t.janelaInicio}`,
    ),
    check("parada_lat", sql`${t.lat} is null or ${t.lat} between -90 and 90`),
    check("parada_lng", sql`${t.lng} is null or ${t.lng} between -180 and 180`),
    check("parada_volumes", sql`${t.volumes} is null or ${t.volumes} between 1 and 9999`),
    check("parada_lugar", sql`${t.lugar} is null or ${t.lugar} ~ '^((frente|meio|fundo)( (esquerda|direita))?|esquerda|direita)$'`),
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
    /** Quem fez. Quem preenche é o banco (gatilho evento_autor): o app não consegue anotar em nome de outro. */
    autorId: text("autor_id")
      .references(() => usuario.id, { onDelete: "set null" }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    doDono("evento_do_dono", sql`exists (select 1 from linha l where l.id = ${t.linhaId} and l.usuario_id = ${EU})`),
    pgPolicy("evento_empresa_ver", { for: "select", to: appWeb, using: sql`exists (select 1 from linha l where l.id = ${t.linhaId} and ${DESPACHO_L})` }),
    pgPolicy("evento_empresa_anotar", {
      for: "insert",
      to: appWeb,
      withCheck: sql`exists (select 1 from linha l where l.id = ${t.linhaId} and ${DESPACHO_L})`,
    }),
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
    /** Quem fez, quando não foi a própria pessoa (convites, papéis, desligamentos). */
    atorId: text("ator_id").references(() => usuario.id, { onDelete: "set null" }),
    empresaId: uuid("empresa_id").references(() => empresa.id, { onDelete: "set null" }),
    ipHmac: text("ip_hmac"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Quem usa o app só acrescenta, e só em nome próprio. Ler fica com o servidor.
    pgPolicy("evento_seguranca_anota", { for: "insert", to: appWeb, withCheck: sql`${t.atorId} = ${EU}` }),
    index("evento_seguranca_empresa_idx").on(t.empresaId, t.criadoEm),
    index("evento_seguranca_usuario_idx").on(t.usuarioId, t.criadoEm),
    index("evento_seguranca_ator_idx").on(t.atorId, t.criadoEm),
    index("evento_seguranca_criado_idx").on(t.criadoEm),
  ],
).enableRLS();

// ---------- Empresas e papéis (ADR-011) ----------
// As regras de quem pode o quê estão nas funções `privado.*` (migração 0006) e valem
// dentro do banco: a política recusa mesmo que o app esqueça de conferir.

export const empresa = pgTable(
  "empresa",
  {
    id: uuid().primaryKey().defaultRandom(),
    nome: text().notNull(),
    /** Preenchido = suspensa: ninguém dela abre as telas da empresa; nada é apagado. */
    suspensaEm: timestamp("suspensa_em", { withTimezone: true }),
    criadaPor: text("criada_por").references(() => usuario.id, { onDelete: "set null" }),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    pgPolicy("empresa_ver", { for: "select", to: appWeb, using: sql`(select privado.sou_admin()) or privado.tenho_papel(${t.id}, '{motorista,despachante,responsavel}')` }),
    pgPolicy("empresa_criar", { for: "insert", to: appWeb, withCheck: sql`(select privado.sou_admin()) and ${t.criadaPor} = ${EU}` }),
    pgPolicy("empresa_mudar", { for: "update", to: appWeb, using: sql`(select privado.sou_admin())`, withCheck: sql`(select privado.sou_admin())` }),
    check("empresa_nome", sql`length(${t.nome}) between 2 and 80`),
  ],
).enableRLS();

/** Quem tem qual papel em qual empresa. Nunca é apagado: `ate` encerra, e o resto é a prova de quem tinha acesso. */
export const vinculo = pgTable(
  "vinculo",
  {
    id: uuid().primaryKey().defaultRandom(),
    empresaId: uuid("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "restrict" }),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "restrict" }),
    papel: papelEmpresa().notNull(),
    desde: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ate: timestamp({ withTimezone: true }),
    dadoPor: text("dado_por").references(() => usuario.id, { onDelete: "set null" }),
    tiradoPor: text("tirado_por").references(() => usuario.id, { onDelete: "set null" }),
  },
  (t) => [
    pgPolicy("vinculo_ver", {
      for: "select",
      to: appWeb,
      using: sql`${t.usuarioId} = ${EU} or privado.tenho_papel(${t.empresaId}, '{despachante,responsavel}') or privado.pode_dar(${t.empresaId}, ${t.papel})`,
    }),
    // Só liga quem aceitou um convite para este papel ou já é da empresa (troca de papel).
    pgPolicy("vinculo_dar", {
      for: "insert",
      to: appWeb,
      withCheck: sql`${t.dadoPor} = ${EU} and ${t.usuarioId} <> ${EU} and ${t.ate} is null and privado.pode_dar(${t.empresaId}, ${t.papel}) and privado.pode_ligar(${t.empresaId}, ${t.usuarioId}, ${t.papel})`,
    }),
    // Encerrar: a própria pessoa, ou quem poderia dar aquele papel (menos o administrador do app).
    pgPolicy("vinculo_tirar", {
      for: "update",
      to: appWeb,
      using: sql`${t.ate} is null and (${t.usuarioId} = ${EU} or (privado.pode_dar(${t.empresaId}, ${t.papel}) and not (select privado.sou_admin())))`,
      withCheck: sql`${t.ate} is not null and ${t.tiradoPor} = ${EU}`,
    }),
    uniqueIndex("vinculo_ativo_uq").on(t.usuarioId, t.empresaId, t.papel).where(sql`${t.ate} is null`),
    index("vinculo_empresa_idx").on(t.empresaId),
  ],
).enableRLS();

/**
 * Convite por link de uso único. Guarda só o hash do código: quem ler o banco não
 * consegue usar o link. Não guarda telefone. Aceitar é pela função `privado.aceitar_convite`.
 */
export const linkAcesso = pgTable(
  "link_acesso",
  {
    id: uuid().primaryKey().defaultRandom(),
    codigoHash: text("codigo_hash").notNull().unique(),
    empresaId: uuid("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "restrict" }),
    papel: papelEmpresa().notNull(),
    nome: text().notNull(),
    criadoPor: text("criado_por").references(() => usuario.id, { onDelete: "set null" }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    aceitoPor: text("aceito_por").references(() => usuario.id, { onDelete: "set null" }),
    aceitoEm: timestamp("aceito_em", { withTimezone: true }),
    /** Fim do convite: confirmado ("é ele"), recusado ("não é") ou cancelado antes do aceite. */
    encerradoEm: timestamp("encerrado_em", { withTimezone: true }),
    encerradoPor: text("encerrado_por").references(() => usuario.id, { onDelete: "set null" }),
    confirmado: boolean().notNull().default(false),
  },
  (t) => [
    pgPolicy("link_acesso_ver", { for: "select", to: appWeb, using: sql`privado.pode_dar(${t.empresaId}, ${t.papel})` }),
    pgPolicy("link_acesso_criar", {
      for: "insert",
      to: appWeb,
      withCheck: sql`${t.criadoPor} = ${EU} and ${t.aceitoPor} is null and ${t.encerradoEm} is null and ${t.expiraEm} <= now() + interval '48 hours' and privado.pode_dar(${t.empresaId}, ${t.papel})`,
    }),
    pgPolicy("link_acesso_encerrar", {
      for: "update",
      to: appWeb,
      using: sql`${t.encerradoEm} is null and privado.pode_dar(${t.empresaId}, ${t.papel})`,
      withCheck: sql`${t.encerradoEm} is not null and ${t.encerradoPor} = ${EU} and privado.pode_dar(${t.empresaId}, ${t.papel})`,
    }),
    index("link_acesso_empresa_idx").on(t.empresaId),
    index("link_acesso_aceito_idx").on(t.aceitoPor),
    check("link_acesso_nome", sql`length(${t.nome}) between 1 and 80`),
  ],
).enableRLS();

// ---------- Painel do dono (ADR-015) ----------

/** Empresas em que quem está usando é o responsável. Também perguntado uma vez por consulta. */
const respondo = (empresaId: AnyPgColumn) => sql`${empresaId} = any ((select privado.empresas_que_respondo())::uuid[])`;
/** Só quem dirige para a empresa hoje recebe veículo ou vencimento dela. */
const daEquipe = (empresaId: AnyPgColumn, usuarioId: AnyPgColumn) => sql`(${usuarioId} is null or privado.dirige(${empresaId}, ${usuarioId}))`;

export const veiculo = pgTable(
  "veiculo",
  {
    id: uuid().primaryKey().defaultRandom(),
    empresaId: uuid("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "cascade" }),
    placa: text().notNull(),
    tipo: text().notNull(),
    situacao: situacaoVeiculo().notNull().default("rodando"),
    /** Vendido ou devolvido. Continua guardado para saber quem dirigia o quê. */
    saiuEm: timestamp("saiu_em", { withTimezone: true }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Quem despacha vê a frota; só o responsável muda.
    pgPolicy("veiculo_ver", { for: "select", to: appWeb, using: meuDespacho(t.empresaId) }),
    pgPolicy("veiculo_criar", { for: "insert", to: appWeb, withCheck: respondo(t.empresaId) }),
    pgPolicy("veiculo_mudar", { for: "update", to: appWeb, using: sql`${t.saiuEm} is null and ${respondo(t.empresaId)}`, withCheck: respondo(t.empresaId) }),
    uniqueIndex("veiculo_placa_uq").on(t.empresaId, t.placa).where(sql`${t.saiuEm} is null`),
    // Alvo das ligações abaixo: o veículo é sempre da mesma empresa de quem aponta para ele.
    unique("veiculo_empresa_uq").on(t.id, t.empresaId),
    check("veiculo_placa", sql`${t.placa} ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'`),
    check("veiculo_tipo", sql`length(${t.tipo}) between 1 and 40`),
  ],
).enableRLS();

/** Quem dirigia qual veículo, desde e até quando. Encerrado, some depois de um ano (faxina). */
export const usoVeiculo = pgTable(
  "uso_veiculo",
  {
    id: uuid().primaryKey().defaultRandom(),
    empresaId: uuid("empresa_id").notNull(),
    veiculoId: uuid("veiculo_id").notNull(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    desde: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ate: timestamp({ withTimezone: true }),
  },
  (t) => [
    foreignKey({ name: "uso_veiculo_veiculo_fk", columns: [t.veiculoId, t.empresaId], foreignColumns: [veiculo.id, veiculo.empresaId] }).onDelete("cascade"),
    pgPolicy("uso_veiculo_ver", { for: "select", to: appWeb, using: meuDespacho(t.empresaId) }),
    pgPolicy("uso_veiculo_dar", { for: "insert", to: appWeb, withCheck: sql`${t.ate} is null and ${respondo(t.empresaId)} and ${daEquipe(t.empresaId, t.usuarioId)}` }),
    pgPolicy("uso_veiculo_encerrar", { for: "update", to: appWeb, using: sql`${t.ate} is null and ${respondo(t.empresaId)}`, withCheck: sql`${t.ate} is not null and ${respondo(t.empresaId)}` }),
    // Um motorista por veículo e um veículo por motorista de cada vez.
    uniqueIndex("uso_veiculo_ativo_uq").on(t.veiculoId).where(sql`${t.ate} is null`),
    uniqueIndex("uso_veiculo_motorista_uq").on(t.empresaId, t.usuarioId).where(sql`${t.ate} is null`),
    index("uso_veiculo_usuario_idx").on(t.usuarioId),
    check("uso_veiculo_periodo", sql`${t.ate} is null or ${t.ate} >= ${t.desde}`),
  ],
).enableRLS();

/** Quando vence cada documento de motorista ou de veículo. Some quando a pessoa sai da empresa (gatilho vinculo_solta_frota). */
export const vencimento = pgTable(
  "vencimento",
  {
    id: uuid().primaryKey().defaultRandom(),
    empresaId: uuid("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "cascade" }),
    veiculoId: uuid("veiculo_id"),
    usuarioId: text("usuario_id").references(() => usuario.id, { onDelete: "cascade" }),
    documento: documentoVencimento().notNull(),
    vence: date().notNull(),
  },
  (t) => [
    foreignKey({ name: "vencimento_veiculo_fk", columns: [t.veiculoId, t.empresaId], foreignColumns: [veiculo.id, veiculo.empresaId] }).onDelete("cascade"),
    pgPolicy("vencimento_ver", { for: "select", to: appWeb, using: respondo(t.empresaId) }),
    // Documento de motorista: só o responsável e o próprio. Quem despacha vê só os dos veículos.
    pgPolicy("vencimento_veiculo_ver", { for: "select", to: appWeb, using: sql`${t.veiculoId} is not null and ${meuDespacho(t.empresaId)}` }),
    pgPolicy("vencimento_meu_ver", { for: "select", to: appWeb, using: sql`${t.usuarioId} = ${EU}` }),
    pgPolicy("vencimento_anotar", { for: "insert", to: appWeb, withCheck: sql`${respondo(t.empresaId)} and ${daEquipe(t.empresaId, t.usuarioId)}` }),
    pgPolicy("vencimento_mudar", { for: "update", to: appWeb, using: respondo(t.empresaId), withCheck: respondo(t.empresaId) }),
    pgPolicy("vencimento_apagar", { for: "delete", to: appWeb, using: respondo(t.empresaId) }),
    uniqueIndex("vencimento_veiculo_uq").on(t.veiculoId, t.documento).where(sql`${t.veiculoId} is not null`),
    uniqueIndex("vencimento_motorista_uq").on(t.empresaId, t.usuarioId, t.documento).where(sql`${t.usuarioId} is not null`),
    index("vencimento_usuario_idx").on(t.usuarioId),
    check(
      "vencimento_de_quem",
      sql`(${t.usuarioId} is not null and ${t.veiculoId} is null and ${t.documento} in ('cnh', 'toxicologico', 'curso')) or (${t.veiculoId} is not null and ${t.usuarioId} is null and ${t.documento} in ('licenciamento', 'tacografo', 'seguro', 'revisao'))`,
    ),
  ],
).enableRLS();

/**
 * O que sobra das linhas da empresa depois dos 90 dias: só contas por dia e cidade, sem cliente, sem endereço
 * e sem motorista. Quem escreve é a limpeza; ninguém lê direto, só por `privado.resultado_por_dia`.
 */
export const resumoDia = pgTable(
  "resumo_dia",
  {
    empresaId: uuid("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "cascade" }),
    data: date().notNull(),
    cidade: text().notNull(),
    tipo: tipoParada().notNull(),
    situacao: situacaoResumo().notNull(),
    motivo: text().notNull(),
    n: integer().notNull(),
    comHorario: integer("com_horario").notNull(),
    noHorario: integer("no_horario").notNull(),
    resolvidas: integer().notNull(),
    diasResolver: integer("dias_resolver").notNull(),
  },
  (t) => [primaryKey({ columns: [t.empresaId, t.data, t.cidade, t.tipo, t.situacao, t.motivo] }), check("resumo_dia_n", sql`${t.n} > 0`)],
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
