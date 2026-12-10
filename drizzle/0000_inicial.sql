CREATE TYPE "public"."app_navegacao" AS ENUM('waze', 'maps');--> statement-breakpoint
CREATE TYPE "public"."qualidade_geo" AS ENUM('exata', 'aproximada', 'confirmada_manual');--> statement-breakpoint
CREATE TYPE "public"."status_linha" AS ENUM('rascunho', 'montada', 'em_rota', 'encerrada');--> statement-breakpoint
CREATE TYPE "public"."status_parada" AS ENUM('pendente', 'feita', 'nao_deu', 'pulada');--> statement-breakpoint
CREATE TYPE "public"."tipo_parada" AS ENUM('entrega', 'coleta');--> statement-breakpoint
CREATE TABLE "conta" (
	"id" text PRIMARY KEY NOT NULL,
	"conta_id" text NOT NULL,
	"provedor_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expira_em" timestamp with time zone,
	"refresh_token_expira_em" timestamp with time zone,
	"escopo" text,
	"senha_hash" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conta" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "endereco_salvo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" text NOT NULL,
	"apelido" text NOT NULL,
	"texto_normalizado" text NOT NULL,
	"place_id" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "endereco_salvo_lat" CHECK ("endereco_salvo"."lat" between -90 and 90),
	CONSTRAINT "endereco_salvo_lng" CHECK ("endereco_salvo"."lng" between -180 and 180)
);
--> statement-breakpoint
ALTER TABLE "endereco_salvo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "evento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"linha_id" uuid NOT NULL,
	"parada_id" uuid,
	"tipo" text NOT NULL,
	"payload" jsonb,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "evento" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "limite_tentativa" (
	"chave" text PRIMARY KEY NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"janela_inicio" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "limite_tentativa_positivo" CHECK ("limite_tentativa"."tentativas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "limite_tentativa" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "linha" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" text NOT NULL,
	"data" date NOT NULL,
	"status" "status_linha" DEFAULT 'rascunho' NOT NULL,
	"origem_lat" double precision,
	"origem_lng" double precision,
	"destino_lat" double precision,
	"destino_lng" double precision,
	"km_ordem_original" double precision,
	"km_otimizada" double precision,
	"min_ordem_original" integer,
	"min_otimizada" integer,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"encerrada_em" timestamp with time zone,
	CONSTRAINT "linha_km" CHECK (coalesce("linha"."km_ordem_original", 0) >= 0 and coalesce("linha"."km_otimizada", 0) >= 0),
	CONSTRAINT "linha_min" CHECK (coalesce("linha"."min_ordem_original", 0) >= 0 and coalesce("linha"."min_otimizada", 0) >= 0)
);
--> statement-breakpoint
ALTER TABLE "linha" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "parada" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"linha_id" uuid NOT NULL,
	"tipo" "tipo_parada" NOT NULL,
	"texto_original" text NOT NULL,
	"cliente" text,
	"endereco_formatado" text,
	"cidade" text,
	"place_id" text,
	"lat" double precision,
	"lng" double precision,
	"qualidade_geo" "qualidade_geo",
	"observacao" text,
	"ordem" integer,
	"status" "status_parada" DEFAULT 'pendente' NOT NULL,
	"motivo_nao_deu" text,
	"concluida_em" timestamp with time zone,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parada_lat" CHECK ("parada"."lat" is null or "parada"."lat" between -90 and 90),
	CONSTRAINT "parada_lng" CHECK ("parada"."lng" is null or "parada"."lng" between -180 and 180),
	CONSTRAINT "parada_ordem" CHECK ("parada"."ordem" is null or "parada"."ordem" >= 0)
);
--> statement-breakpoint
ALTER TABLE "parada" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sessao" (
	"id" text PRIMARY KEY NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" text,
	"user_agent" text,
	"usuario_id" text NOT NULL,
	CONSTRAINT "sessao_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "sessao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "usuario" (
	"id" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"email_verificado" boolean DEFAULT false NOT NULL,
	"imagem" text,
	"usuario" text,
	"usuario_exibicao" text,
	"app_navegacao" "app_navegacao" DEFAULT 'waze' NOT NULL,
	"base_lat" double precision,
	"base_lng" double precision,
	"base_endereco" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_email_unique" UNIQUE("email"),
	CONSTRAINT "usuario_usuario_unique" UNIQUE("usuario"),
	CONSTRAINT "usuario_base_lat" CHECK ("usuario"."base_lat" is null or "usuario"."base_lat" between -90 and 90),
	CONSTRAINT "usuario_base_lng" CHECK ("usuario"."base_lng" is null or "usuario"."base_lng" between -180 and 180)
);
--> statement-breakpoint
ALTER TABLE "usuario" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "verificacao" (
	"id" text PRIMARY KEY NOT NULL,
	"identificador" text NOT NULL,
	"valor" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verificacao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conta" ADD CONSTRAINT "conta_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endereco_salvo" ADD CONSTRAINT "endereco_salvo_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evento" ADD CONSTRAINT "evento_linha_id_linha_id_fk" FOREIGN KEY ("linha_id") REFERENCES "public"."linha"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evento" ADD CONSTRAINT "evento_parada_id_parada_id_fk" FOREIGN KEY ("parada_id") REFERENCES "public"."parada"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linha" ADD CONSTRAINT "linha_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parada" ADD CONSTRAINT "parada_linha_id_linha_id_fk" FOREIGN KEY ("linha_id") REFERENCES "public"."linha"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessao" ADD CONSTRAINT "sessao_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conta_usuario_idx" ON "conta" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "endereco_salvo_usuario_texto_uq" ON "endereco_salvo" USING btree ("usuario_id","texto_normalizado");--> statement-breakpoint
CREATE INDEX "evento_linha_idx" ON "evento" USING btree ("linha_id","criado_em");--> statement-breakpoint
CREATE INDEX "evento_parada_idx" ON "evento" USING btree ("parada_id");--> statement-breakpoint
CREATE INDEX "linha_usuario_data_idx" ON "linha" USING btree ("usuario_id","data");--> statement-breakpoint
CREATE INDEX "parada_linha_ordem_idx" ON "parada" USING btree ("linha_id","ordem");--> statement-breakpoint
CREATE INDEX "sessao_usuario_idx" ON "sessao" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "verificacao_identificador_idx" ON "verificacao" USING btree ("identificador");