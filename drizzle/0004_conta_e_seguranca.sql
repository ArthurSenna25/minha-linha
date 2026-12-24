CREATE TYPE "public"."tipo_evento_seguranca" AS ENUM('entrou', 'entrada_recusada', 'entrada_limitada', 'entrada_bloqueada', 'saiu', 'saiu_de_todos', 'senha_trocada', 'senha_recusada', 'senha_redefinida', 'conta_bloqueada', 'conta_desbloqueada');--> statement-breakpoint
CREATE TABLE "evento_seguranca" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" "tipo_evento_seguranca" NOT NULL,
	"usuario_id" text,
	"ip_hmac" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "evento_seguranca" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "bloqueado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "evento_seguranca" ADD CONSTRAINT "evento_seguranca_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evento_seguranca_usuario_idx" ON "evento_seguranca" USING btree ("usuario_id","criado_em");--> statement-breakpoint
CREATE INDEX "evento_seguranca_criado_idx" ON "evento_seguranca" USING btree ("criado_em");--> statement-breakpoint
-- Escrito à mão: tabela nova também sem acesso para os papéis públicos do Supabase.
DO $$
DECLARE
	papel text;
BEGIN
	FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
		IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
			EXECUTE format('REVOKE ALL ON TABLE public.evento_seguranca FROM %I', papel);
		END IF;
	END LOOP;
END
$$;
