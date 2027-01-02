ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'link_senha_criado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'link_senha_usado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'segundo_codigo_ligado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'segundo_codigo_recusado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'codigo_reserva_usado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'segundo_codigo_tirado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'dados_baixados';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_seguranca" ADD VALUE IF NOT EXISTS 'conta_excluida';--> statement-breakpoint
CREATE TABLE "link_senha" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo_hash" text NOT NULL,
	"usuario_id" text NOT NULL,
	"empresa_id" uuid,
	"criado_por" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	CONSTRAINT "link_senha_codigo_hash_unique" UNIQUE("codigo_hash")
);
--> statement-breakpoint
ALTER TABLE "link_senha" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "segundo_fator" (
	"id" text PRIMARY KEY NOT NULL,
	"segredo" text NOT NULL,
	"codigos_reserva" text NOT NULL,
	"usuario_id" text NOT NULL,
	"verificado" boolean DEFAULT false NOT NULL,
	"falhas" integer DEFAULT 0 NOT NULL,
	"travado_ate" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "segundo_fator" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "segundo_codigo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "ultimo_uso_em" date;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "privacidade_versao" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "privacidade_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "ia_aceita_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "link_senha" ADD CONSTRAINT "link_senha_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_senha" ADD CONSTRAINT "link_senha_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_senha" ADD CONSTRAINT "link_senha_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segundo_fator" ADD CONSTRAINT "segundo_fator_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "link_senha_usuario_idx" ON "link_senha" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "segundo_fator_usuario_uq" ON "segundo_fator" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "evento_seguranca_ator_idx" ON "evento_seguranca" USING btree ("ator_id","criado_em");--> statement-breakpoint
-- ADR-016. Aparelho e IP de cada sessão não são usados para nada: param de ser gravados e os antigos somem.
UPDATE "sessao" SET "ip" = NULL, "user_agent" = NULL WHERE "ip" IS NOT NULL OR "user_agent" IS NOT NULL;--> statement-breakpoint
-- Último uso começa do que as sessões abertas já diziam.
UPDATE "usuario" u SET "ultimo_uso_em" = s.dia FROM (
	SELECT "usuario_id", (max("atualizado_em") AT TIME ZONE 'America/Sao_Paulo')::date AS dia FROM "sessao" GROUP BY 1) s
	WHERE s."usuario_id" = u."id";--> statement-breakpoint
GRANT SELECT (privacidade_versao, privacidade_em, ia_aceita_em), UPDATE (privacidade_versao, privacidade_em, ia_aceita_em) ON usuario TO app_web;--> statement-breakpoint
-- O administrador do app só vale com o segundo código ligado: senha descoberta sozinha não abre nada.
CREATE OR REPLACE FUNCTION privado.sou_admin() RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT EXISTS (SELECT 1 FROM public.usuario u WHERE u.id = privado.eu() AND u.administrador AND u.segundo_codigo AND u.bloqueado_em IS NULL) $$;--> statement-breakpoint
-- Quem pode gerar link de senha nova para alguém da empresa. Só para conta que nasceu de um convite DESTA empresa
-- (senão ela abriria a conta pessoal de quem já usava o app) e só se eu puder dar TODOS os papéis que a pessoa tem hoje.
CREATE FUNCTION privado.pode_dar_senha(p_empresa uuid, p_usuario text) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT p_usuario <> privado.eu()
		AND EXISTS (SELECT 1 FROM public.usuario u WHERE u.id = p_usuario AND u.criada_por_convite AND NOT u.administrador AND u.bloqueado_em IS NULL)
		AND p_empresa = (SELECT l.empresa_id FROM public.link_acesso l WHERE l.aceito_por = p_usuario ORDER BY l.aceito_em LIMIT 1)
		AND EXISTS (SELECT 1 FROM public.vinculo v WHERE v.usuario_id = p_usuario AND v.empresa_id = p_empresa AND v.ate IS NULL)
		AND NOT EXISTS (SELECT 1 FROM public.vinculo v WHERE v.usuario_id = p_usuario AND v.ate IS NULL
			AND (v.empresa_id <> p_empresa OR NOT privado.pode_dar(p_empresa, v.papel))) $$;--> statement-breakpoint
-- Cria o link (o app manda só o hash) e anota. Sem empresa = administrador do app, para qualquer conta menos a de administrador.
-- Um link novo derruba o anterior da mesma pessoa.
CREATE FUNCTION privado.criar_link_senha(p_empresa uuid, p_usuario text, p_hash text) RETURNS boolean
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
BEGIN
	IF p_empresa IS NULL THEN
		IF NOT privado.sou_admin() OR NOT EXISTS (SELECT 1 FROM public.usuario u WHERE u.id = p_usuario AND NOT u.administrador AND u.bloqueado_em IS NULL) THEN
			RETURN false;
		END IF;
	ELSIF privado.pode_dar_senha(p_empresa, p_usuario) IS NOT TRUE THEN
		RETURN false;
	END IF;
	DELETE FROM public.link_senha WHERE usuario_id = p_usuario AND usado_em IS NULL;
	INSERT INTO public.link_senha (codigo_hash, usuario_id, empresa_id, criado_por, expira_em)
		VALUES (p_hash, p_usuario, p_empresa, privado.eu(), now() + interval '1 hour');
	INSERT INTO public.evento_seguranca (tipo, usuario_id, ator_id, empresa_id) VALUES ('link_senha_criado', p_usuario, privado.eu(), p_empresa);
	RETURN true;
END
$$;--> statement-breakpoint
-- O administrador do app acha a conta pelo usuário que a pessoa diz. Devolve só o necessário para a mensagem.
CREATE FUNCTION privado.achar_conta(p_usuario text) RETURNS TABLE (id text, nome text)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT u.id, u.nome FROM public.usuario u WHERE u.usuario = p_usuario AND (SELECT privado.sou_admin()) $$;--> statement-breakpoint
-- Link que ainda vale. Quem gerou precisa continuar com acesso à empresa e a pessoa também: desligou, o link morre.
-- Só o login chama (sem GRANT para app_web).
CREATE FUNCTION privado.ver_link_senha(p_hash text) RETURNS TABLE (link_id uuid, usuario_id text, usuario text, quem text)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT l.id, u.id, u.usuario, c.nome
		FROM public.link_senha l JOIN public.usuario u ON u.id = l.usuario_id JOIN public.usuario c ON c.id = l.criado_por
		WHERE l.codigo_hash = p_hash AND l.usado_em IS NULL AND l.expira_em > now() AND u.bloqueado_em IS NULL AND c.bloqueado_em IS NULL
			AND (l.empresa_id IS NULL OR (
				EXISTS (SELECT 1 FROM public.empresa e WHERE e.id = l.empresa_id AND e.suspensa_em IS NULL)
				AND EXISTS (SELECT 1 FROM public.vinculo v WHERE v.empresa_id = l.empresa_id AND v.usuario_id = l.usuario_id AND v.ate IS NULL)
				AND (c.administrador OR EXISTS (SELECT 1 FROM public.vinculo v WHERE v.empresa_id = l.empresa_id AND v.usuario_id = l.criado_por AND v.papel <> 'motorista' AND v.ate IS NULL)))) $$;--> statement-breakpoint
-- Pessoas ganha o dia do último uso e se dá para gerar link de senha. Precisa recriar: o Postgres não muda as colunas de uma função.
DROP FUNCTION privado.pessoas(uuid);--> statement-breakpoint
CREATE FUNCTION privado.pessoas(p_empresa uuid)
	RETURNS TABLE (vinculo_id uuid, usuario_id text, nome text, usuario text, papel public.papel_empresa, desde timestamptz, ultimo_uso date, pode_senha boolean)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT v.id, u.id, u.nome, u.usuario, v.papel, v.desde, u.ultimo_uso_em, coalesce(privado.pode_dar_senha(p_empresa, u.id), false)
		FROM public.vinculo v JOIN public.usuario u ON u.id = v.usuario_id
		WHERE v.empresa_id = p_empresa AND v.ate IS NULL
			AND (privado.tenho_papel(p_empresa, '{despachante,responsavel}') OR (v.papel = 'responsavel' AND privado.sou_admin()))
		ORDER BY v.papel DESC, u.nome $$;--> statement-breakpoint
-- Histórico da própria conta: o que eu fiz e o que fizeram com ela.
CREATE FUNCTION privado.meu_historico(p_limite integer) RETURNS TABLE (quando timestamptz, tipo text, quem text, alvo text, empresa text)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ WITH eu AS MATERIALIZED (SELECT privado.eu() AS id), s AS (
			(SELECT x.* FROM public.evento_seguranca x WHERE x.usuario_id = (SELECT id FROM eu) ORDER BY x.criado_em DESC LIMIT least(p_limite, 500))
			UNION ALL
			(SELECT x.* FROM public.evento_seguranca x WHERE x.ator_id = (SELECT id FROM eu) AND x.usuario_id IS DISTINCT FROM (SELECT id FROM eu) ORDER BY x.criado_em DESC LIMIT least(p_limite, 500)))
		SELECT s.criado_em, s.tipo::text, CASE WHEN s.ator_id <> eu.id THEN a.nome END, CASE WHEN s.usuario_id <> eu.id THEN u.nome END, e.nome
		FROM eu, s LEFT JOIN public.usuario a ON a.id = s.ator_id LEFT JOIN public.usuario u ON u.id = s.usuario_id LEFT JOIN public.empresa e ON e.id = s.empresa_id
		ORDER BY s.criado_em DESC LIMIT least(p_limite, 500) $$;--> statement-breakpoint
-- Histórico da empresa: convites, papéis e links de senha. Não mostra quando cada um entra no app.
-- O administrador do app vê o mesmo, mas só com o nome de quem é ou já foi responsável.
CREATE FUNCTION privado.historico_da_empresa(p_empresa uuid, p_limite integer) RETURNS TABLE (quando timestamptz, tipo text, quem text, alvo text, empresa text)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ WITH eu AS (SELECT privado.tenho_papel(p_empresa, '{responsavel}') AS resp, privado.sou_admin() AS adm)
		SELECT s.criado_em, s.tipo::text,
			CASE WHEN eu.resp OR a.administrador OR EXISTS (SELECT 1 FROM public.vinculo v WHERE v.empresa_id = p_empresa AND v.usuario_id = a.id AND v.papel = 'responsavel') THEN a.nome END,
			CASE WHEN eu.resp OR EXISTS (SELECT 1 FROM public.vinculo v WHERE v.empresa_id = p_empresa AND v.usuario_id = u.id AND v.papel = 'responsavel') THEN u.nome END,
			NULL::text
		FROM eu, public.evento_seguranca s LEFT JOIN public.usuario a ON a.id = s.ator_id LEFT JOIN public.usuario u ON u.id = s.usuario_id
		WHERE s.empresa_id = p_empresa AND (eu.resp OR eu.adm)
		ORDER BY s.criado_em DESC LIMIT least(p_limite, 500) $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION privado.pode_dar_senha(uuid, text), privado.criar_link_senha(uuid, text, text), privado.achar_conta(text), privado.ver_link_senha(text), privado.pessoas(uuid), privado.meu_historico(integer), privado.historico_da_empresa(uuid, integer) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privado.criar_link_senha(uuid, text, text), privado.achar_conta(text), privado.pessoas(uuid), privado.meu_historico(integer), privado.historico_da_empresa(uuid, integer) TO app_web;
