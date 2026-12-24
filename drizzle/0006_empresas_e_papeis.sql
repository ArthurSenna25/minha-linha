CREATE TYPE "public"."papel_empresa" AS ENUM('motorista', 'despachante', 'responsavel');--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'empresa_criada';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'empresa_suspensa';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'empresa_reativada';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'convite_criado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'convite_cancelado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'convite_aceito';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'acesso_confirmado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'acesso_recusado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'acesso_tirado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'papel_mudado';--> statement-breakpoint
CREATE TABLE "empresa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"suspensa_em" timestamp with time zone,
	"criada_por" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "empresa_nome" CHECK (length("empresa"."nome") between 2 and 80)
);
--> statement-breakpoint
ALTER TABLE "empresa" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "link_acesso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo_hash" text NOT NULL,
	"empresa_id" uuid NOT NULL,
	"papel" "papel_empresa" NOT NULL,
	"nome" text NOT NULL,
	"criado_por" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"aceito_por" text,
	"aceito_em" timestamp with time zone,
	"encerrado_em" timestamp with time zone,
	"encerrado_por" text,
	"confirmado" boolean DEFAULT false NOT NULL,
	CONSTRAINT "link_acesso_codigo_hash_unique" UNIQUE("codigo_hash"),
	CONSTRAINT "link_acesso_nome" CHECK (length("link_acesso"."nome") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "link_acesso" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "vinculo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"usuario_id" text NOT NULL,
	"papel" "papel_empresa" NOT NULL,
	"desde" timestamp with time zone DEFAULT now() NOT NULL,
	"ate" timestamp with time zone,
	"dado_por" text,
	"tirado_por" text
);
--> statement-breakpoint
ALTER TABLE "vinculo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "evento_seguranca" ADD COLUMN "ator_id" text;--> statement-breakpoint
ALTER TABLE "evento_seguranca" ADD COLUMN "empresa_id" uuid;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "administrador" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "criada_por_convite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "empresa" ADD CONSTRAINT "empresa_criada_por_usuario_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_acesso" ADD CONSTRAINT "link_acesso_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_acesso" ADD CONSTRAINT "link_acesso_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_acesso" ADD CONSTRAINT "link_acesso_aceito_por_usuario_id_fk" FOREIGN KEY ("aceito_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_acesso" ADD CONSTRAINT "link_acesso_encerrado_por_usuario_id_fk" FOREIGN KEY ("encerrado_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo" ADD CONSTRAINT "vinculo_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo" ADD CONSTRAINT "vinculo_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo" ADD CONSTRAINT "vinculo_dado_por_usuario_id_fk" FOREIGN KEY ("dado_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo" ADD CONSTRAINT "vinculo_tirado_por_usuario_id_fk" FOREIGN KEY ("tirado_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "link_acesso_empresa_idx" ON "link_acesso" USING btree ("empresa_id");--> statement-breakpoint
CREATE INDEX "link_acesso_aceito_idx" ON "link_acesso" USING btree ("aceito_por");--> statement-breakpoint
CREATE UNIQUE INDEX "vinculo_ativo_uq" ON "vinculo" USING btree ("usuario_id","empresa_id","papel") WHERE "vinculo"."ate" is null;--> statement-breakpoint
CREATE INDEX "vinculo_empresa_idx" ON "vinculo" USING btree ("empresa_id");--> statement-breakpoint
ALTER TABLE "evento_seguranca" ADD CONSTRAINT "evento_seguranca_ator_id_usuario_id_fk" FOREIGN KEY ("ator_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evento_seguranca" ADD CONSTRAINT "evento_seguranca_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evento_seguranca_empresa_idx" ON "evento_seguranca" USING btree ("empresa_id","criado_em");--> statement-breakpoint
-- ADR-011: quem pode o quê, decidido dentro do banco. As funções rodam como o dono (SECURITY DEFINER)
-- porque precisam olhar tabelas que `app_web` não lê, e devolvem só o necessário.
CREATE FUNCTION privado.eu() RETURNS text
	LANGUAGE sql STABLE SET search_path = ''
	AS $$ SELECT nullif(current_setting('app.usuario_id', true), '') $$;--> statement-breakpoint
CREATE FUNCTION privado.sou_admin() RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT EXISTS (SELECT 1 FROM public.usuario u WHERE u.id = privado.eu() AND u.administrador AND u.bloqueado_em IS NULL) $$;--> statement-breakpoint
-- Papel ativo em empresa ativa. Empresa suspensa = ninguém tem papel.
CREATE FUNCTION privado.tenho_papel(p_empresa uuid, p_papeis public.papel_empresa[]) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT EXISTS (
		SELECT 1 FROM public.vinculo v JOIN public.empresa e ON e.id = v.empresa_id
		WHERE v.empresa_id = p_empresa AND v.usuario_id = privado.eu() AND v.ate IS NULL
			AND v.papel = ANY (p_papeis) AND e.suspensa_em IS NULL) $$;--> statement-breakpoint
-- Só para baixo. Exceções: responsável também dá "responsável", e o administrador do app só dá "responsável".
CREATE FUNCTION privado.pode_dar(p_empresa uuid, p_papel public.papel_empresa) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT privado.tenho_papel(p_empresa, '{responsavel}')
		OR (p_papel = 'motorista' AND privado.tenho_papel(p_empresa, '{despachante}'))
		OR (p_papel = 'responsavel' AND privado.sou_admin()
			AND EXISTS (SELECT 1 FROM public.empresa e WHERE e.id = p_empresa AND e.suspensa_em IS NULL)) $$;--> statement-breakpoint
-- Ninguém é posto numa empresa sem querer: ou aceitou um convite aberto para este papel,
-- ou já é de lá e um responsável está trocando o papel.
CREATE FUNCTION privado.pode_ligar(p_empresa uuid, p_usuario text, p_papel public.papel_empresa) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT EXISTS (
			SELECT 1 FROM public.link_acesso l
			WHERE l.empresa_id = p_empresa AND l.aceito_por = p_usuario AND l.papel = p_papel AND l.encerrado_em IS NULL)
		OR (privado.tenho_papel(p_empresa, '{responsavel}') AND EXISTS (
			SELECT 1 FROM public.vinculo v
			WHERE v.empresa_id = p_empresa AND v.usuario_id = p_usuario AND v.ate IS NULL)) $$;--> statement-breakpoint
-- Nome e usuário de quem é da empresa. Nunca o endereço de saída nem outro dado da pessoa.
CREATE FUNCTION privado.pessoas(p_empresa uuid)
	RETURNS TABLE (vinculo_id uuid, usuario_id text, nome text, usuario text, papel public.papel_empresa, desde timestamptz)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT v.id, u.id, u.nome, u.usuario, v.papel, v.desde
		FROM public.vinculo v JOIN public.usuario u ON u.id = v.usuario_id
		WHERE v.empresa_id = p_empresa AND v.ate IS NULL
			AND (privado.tenho_papel(p_empresa, '{despachante,responsavel}') OR (v.papel = 'responsavel' AND privado.sou_admin()))
		ORDER BY v.papel DESC, u.nome $$;--> statement-breakpoint
-- Convites em andamento que eu posso resolver: abertos no prazo, ou aceitos esperando o "é ele?".
CREATE FUNCTION privado.convites(p_empresa uuid)
	RETURNS TABLE (id uuid, nome text, papel public.papel_empresa, expira_em timestamptz, criado_por_nome text, aceito_por text, aceito_nome text, aceito_usuario text)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT l.id, l.nome, l.papel, l.expira_em, c.nome, a.id, a.nome, a.usuario
		FROM public.link_acesso l
			LEFT JOIN public.usuario c ON c.id = l.criado_por
			LEFT JOIN public.usuario a ON a.id = l.aceito_por
		WHERE l.empresa_id = p_empresa AND l.encerrado_em IS NULL
			AND (l.aceito_por IS NOT NULL OR l.expira_em > now())
			AND privado.pode_dar(l.empresa_id, l.papel)
		ORDER BY l.aceito_em NULLS LAST, l.criado_em $$;--> statement-breakpoint
-- Para quem abriu o link (mesmo sem conta). Quem tem o código já sabe que o convite existe.
CREATE FUNCTION privado.ver_convite(p_hash text)
	RETURNS TABLE (empresa text, papel public.papel_empresa, nome text, convidou text, situacao text)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT e.nome, l.papel, l.nome, c.nome,
			CASE WHEN l.aceito_por = privado.eu() AND l.encerrado_em IS NULL THEN 'esperando'
				WHEN l.aceito_por = privado.eu() AND l.confirmado THEN 'confirmado'
				WHEN l.aceito_por IS NOT NULL OR l.encerrado_em IS NOT NULL OR l.expira_em <= now() OR e.suspensa_em IS NOT NULL THEN 'encerrado'
				ELSE 'aberto' END
		FROM public.link_acesso l
			JOIN public.empresa e ON e.id = l.empresa_id
			LEFT JOIN public.usuario c ON c.id = l.criado_por
		WHERE l.codigo_hash = p_hash $$;--> statement-breakpoint
-- Aceitar: uma vez só, no prazo, e nunca o próprio convite nem a conta de administrador do app.
CREATE FUNCTION privado.aceitar_convite(p_hash text) RETURNS boolean
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
DECLARE
	v_eu text := privado.eu();
	v_empresa uuid;
BEGIN
	IF NOT EXISTS (SELECT 1 FROM public.usuario u WHERE u.id = v_eu AND NOT u.administrador AND u.bloqueado_em IS NULL) THEN
		RETURN false;
	END IF;
	UPDATE public.link_acesso l SET aceito_por = v_eu, aceito_em = now()
	WHERE l.codigo_hash = p_hash AND l.aceito_por IS NULL AND l.encerrado_em IS NULL AND l.expira_em > now()
		AND l.criado_por IS DISTINCT FROM v_eu
		AND EXISTS (SELECT 1 FROM public.empresa e WHERE e.id = l.empresa_id AND e.suspensa_em IS NULL)
		AND NOT EXISTS (SELECT 1 FROM public.vinculo v WHERE v.empresa_id = l.empresa_id AND v.usuario_id = v_eu AND v.papel = l.papel AND v.ate IS NULL)
	RETURNING l.empresa_id INTO v_empresa;
	IF v_empresa IS NULL THEN
		RETURN false;
	END IF;
	INSERT INTO public.evento_seguranca (tipo, usuario_id, ator_id, empresa_id) VALUES ('convite_aceito', v_eu, v_eu, v_empresa);
	RETURN true;
END
$$;--> statement-breakpoint
-- O que eu aceitei e ainda espera confirmação.
CREATE FUNCTION privado.meus_convites() RETURNS TABLE (empresa text, papel public.papel_empresa, convidou text)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT e.nome, l.papel, c.nome
		FROM public.link_acesso l JOIN public.empresa e ON e.id = l.empresa_id LEFT JOIN public.usuario c ON c.id = l.criado_por
		WHERE l.aceito_por = privado.eu() AND l.encerrado_em IS NULL AND e.suspensa_em IS NULL $$;--> statement-breakpoint
-- A empresa nunca fica sem responsável. Tranca a empresa antes de contar: dois saindo juntos não passam.
CREATE FUNCTION privado.guarda_ultimo_responsavel() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
BEGIN
	PERFORM 1 FROM public.empresa e WHERE e.id = OLD.empresa_id FOR UPDATE;
	IF NOT EXISTS (
		SELECT 1 FROM public.vinculo v
		WHERE v.empresa_id = OLD.empresa_id AND v.papel = 'responsavel' AND v.ate IS NULL AND v.id <> OLD.id
	) THEN
		RAISE EXCEPTION 'ultimo_responsavel' USING ERRCODE = 'P0001';
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER vinculo_ultimo_responsavel BEFORE UPDATE OF ate ON vinculo
	FOR EACH ROW WHEN (OLD.papel = 'responsavel' AND OLD.ate IS NULL AND NEW.ate IS NOT NULL)
	EXECUTE FUNCTION privado.guarda_ultimo_responsavel();--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA privado FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA privado TO app_web;--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION privado.guarda_ultimo_responsavel() FROM app_web;--> statement-breakpoint
GRANT SELECT, INSERT ON empresa, vinculo TO app_web;--> statement-breakpoint
GRANT UPDATE (nome, suspensa_em) ON empresa TO app_web;--> statement-breakpoint
GRANT UPDATE (ate, tirado_por) ON vinculo TO app_web;--> statement-breakpoint
-- O hash do código fica de fora da leitura.
GRANT SELECT (id, empresa_id, papel, nome, criado_por, criado_em, expira_em, aceito_por, aceito_em, encerrado_em, encerrado_por, confirmado), INSERT ON link_acesso TO app_web;--> statement-breakpoint
GRANT UPDATE (encerrado_em, encerrado_por, confirmado) ON link_acesso TO app_web;--> statement-breakpoint
GRANT INSERT ON evento_seguranca TO app_web;--> statement-breakpoint
GRANT SELECT (administrador) ON usuario TO app_web;--> statement-breakpoint
CREATE POLICY "evento_seguranca_anota" ON "evento_seguranca" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("evento_seguranca"."ator_id" = (select current_setting('app.usuario_id', true)));--> statement-breakpoint
CREATE POLICY "empresa_ver" ON "empresa" AS PERMISSIVE FOR SELECT TO "app_web" USING ((select privado.sou_admin()) or privado.tenho_papel("empresa"."id", '{motorista,despachante,responsavel}'));--> statement-breakpoint
CREATE POLICY "empresa_criar" ON "empresa" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ((select privado.sou_admin()) and "empresa"."criada_por" = (select current_setting('app.usuario_id', true)));--> statement-breakpoint
CREATE POLICY "empresa_mudar" ON "empresa" AS PERMISSIVE FOR UPDATE TO "app_web" USING ((select privado.sou_admin())) WITH CHECK ((select privado.sou_admin()));--> statement-breakpoint
CREATE POLICY "link_acesso_ver" ON "link_acesso" AS PERMISSIVE FOR SELECT TO "app_web" USING (privado.pode_dar("link_acesso"."empresa_id", "link_acesso"."papel"));--> statement-breakpoint
CREATE POLICY "link_acesso_criar" ON "link_acesso" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("link_acesso"."criado_por" = (select current_setting('app.usuario_id', true)) and "link_acesso"."aceito_por" is null and "link_acesso"."encerrado_em" is null and "link_acesso"."expira_em" <= now() + interval '48 hours' and privado.pode_dar("link_acesso"."empresa_id", "link_acesso"."papel"));--> statement-breakpoint
CREATE POLICY "link_acesso_encerrar" ON "link_acesso" AS PERMISSIVE FOR UPDATE TO "app_web" USING ("link_acesso"."encerrado_em" is null and privado.pode_dar("link_acesso"."empresa_id", "link_acesso"."papel")) WITH CHECK ("link_acesso"."encerrado_em" is not null and "link_acesso"."encerrado_por" = (select current_setting('app.usuario_id', true)) and privado.pode_dar("link_acesso"."empresa_id", "link_acesso"."papel"));--> statement-breakpoint
CREATE POLICY "vinculo_ver" ON "vinculo" AS PERMISSIVE FOR SELECT TO "app_web" USING ("vinculo"."usuario_id" = (select current_setting('app.usuario_id', true)) or privado.tenho_papel("vinculo"."empresa_id", '{despachante,responsavel}') or privado.pode_dar("vinculo"."empresa_id", "vinculo"."papel"));--> statement-breakpoint
CREATE POLICY "vinculo_dar" ON "vinculo" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("vinculo"."dado_por" = (select current_setting('app.usuario_id', true)) and "vinculo"."usuario_id" <> (select current_setting('app.usuario_id', true)) and "vinculo"."ate" is null and privado.pode_dar("vinculo"."empresa_id", "vinculo"."papel") and privado.pode_ligar("vinculo"."empresa_id", "vinculo"."usuario_id", "vinculo"."papel"));--> statement-breakpoint
CREATE POLICY "vinculo_tirar" ON "vinculo" AS PERMISSIVE FOR UPDATE TO "app_web" USING ("vinculo"."ate" is null and ("vinculo"."usuario_id" = (select current_setting('app.usuario_id', true)) or (privado.pode_dar("vinculo"."empresa_id", "vinculo"."papel") and not (select privado.sou_admin())))) WITH CHECK ("vinculo"."ate" is not null and "vinculo"."tirado_por" = (select current_setting('app.usuario_id', true)));
