-- Desfaz 0011: apaga links de senha, segundo código, último uso e as autorizações de privacidade e de IA. Só com OK do dono. Rodar antes do 0010.down.
-- Atenção: volte ANTES o app para a versão anterior. Os tipos novos de evento ficam no enum (o Postgres não tira valor de enum)
-- e não atrapalham. IP e aparelho das sessões, apagados na 0011, não voltam.
DROP FUNCTION IF EXISTS privado.historico_da_empresa(uuid, integer), privado.meu_historico(integer), privado.ver_link_senha(text), privado.achar_conta(text), privado.criar_link_senha(uuid, text, text);
DROP FUNCTION IF EXISTS privado.pessoas(uuid);
CREATE FUNCTION privado.pessoas(p_empresa uuid)
	RETURNS TABLE (vinculo_id uuid, usuario_id text, nome text, usuario text, papel public.papel_empresa, desde timestamptz)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT v.id, u.id, u.nome, u.usuario, v.papel, v.desde
		FROM public.vinculo v JOIN public.usuario u ON u.id = v.usuario_id
		WHERE v.empresa_id = p_empresa AND v.ate IS NULL
			AND (privado.tenho_papel(p_empresa, '{despachante,responsavel}') OR (v.papel = 'responsavel' AND privado.sou_admin()))
		ORDER BY v.papel DESC, u.nome $$;
REVOKE ALL ON FUNCTION privado.pessoas(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION privado.pessoas(uuid) TO app_web;
DROP FUNCTION IF EXISTS privado.pode_dar_senha(uuid, text);
CREATE OR REPLACE FUNCTION privado.sou_admin() RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT EXISTS (SELECT 1 FROM public.usuario u WHERE u.id = privado.eu() AND u.administrador AND u.bloqueado_em IS NULL) $$;
DROP INDEX IF EXISTS "evento_seguranca_ator_idx";
DROP TABLE IF EXISTS "link_senha", "segundo_fator";
ALTER TABLE "usuario" DROP COLUMN IF EXISTS "segundo_codigo", DROP COLUMN IF EXISTS "ultimo_uso_em", DROP COLUMN IF EXISTS "privacidade_versao", DROP COLUMN IF EXISTS "privacidade_em", DROP COLUMN IF EXISTS "ia_aceita_em";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
