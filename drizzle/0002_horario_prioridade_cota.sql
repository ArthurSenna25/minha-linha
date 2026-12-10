CREATE TABLE "geo_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provedor" text NOT NULL,
	"consulta_normalizada" text NOT NULL,
	"endereco_formatado" text,
	"cidade" text,
	"place_id" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"qualidade_geo" "qualidade_geo" NOT NULL,
	"usos" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "geo_cache_lat" CHECK ("geo_cache"."lat" between -90 and 90),
	CONSTRAINT "geo_cache_lng" CHECK ("geo_cache"."lng" between -180 and 180)
);
--> statement-breakpoint
ALTER TABLE "geo_cache" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "uso_api" (
	"dia" date NOT NULL,
	"provedor" text NOT NULL,
	"usuario_id" text NOT NULL,
	"creditos" numeric(10, 2) DEFAULT '0' NOT NULL,
	"chamadas" integer DEFAULT 0 NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uso_api_dia_provedor_usuario_id_pk" PRIMARY KEY("dia","provedor","usuario_id"),
	CONSTRAINT "uso_api_positivo" CHECK ("uso_api"."creditos" >= 0 and "uso_api"."chamadas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "uso_api" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "linha" ADD COLUMN "atualizada_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "prioridade" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "janela_inicio" time;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "janela_fim" time;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "atualizada_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "uso_api" ADD CONSTRAINT "uso_api_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "geo_cache_provedor_consulta_uq" ON "geo_cache" USING btree ("provedor","consulta_normalizada");--> statement-breakpoint
CREATE INDEX "uso_api_usuario_idx" ON "uso_api" USING btree ("usuario_id");--> statement-breakpoint
ALTER TABLE "parada" ADD CONSTRAINT "parada_janela" CHECK ("parada"."janela_inicio" is null or "parada"."janela_fim" is null or "parada"."janela_fim" > "parada"."janela_inicio");--> statement-breakpoint
-- Escrito à mão: tabelas novas também sem acesso para os papéis públicos do Supabase.
DO $$
DECLARE
	papel text;
	tabela text;
BEGIN
	FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
		IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
			FOREACH tabela IN ARRAY ARRAY['geo_cache', 'uso_api'] LOOP
				EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', tabela, papel);
			END LOOP;
		END IF;
	END LOOP;
END
$$;
