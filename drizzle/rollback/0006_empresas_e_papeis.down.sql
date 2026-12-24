-- Desfaz 0006: apaga empresas, papéis e convites (dados inclusos). Só com OK do dono. Rodar antes do 0005.down.
-- Atenção: volte ANTES o app para uma versão sem papéis. Os tipos novos de evento ficam no enum (o Postgres
-- não tira valor de enum) e não atrapalham.
DROP POLICY IF EXISTS "evento_seguranca_anota" ON "evento_seguranca";
REVOKE INSERT ON "evento_seguranca" FROM app_web;
ALTER TABLE "evento_seguranca" DROP COLUMN IF EXISTS "ator_id", DROP COLUMN IF EXISTS "empresa_id";
DROP TABLE IF EXISTS "link_acesso";
DROP TABLE IF EXISTS "vinculo" CASCADE;
DROP TABLE IF EXISTS "empresa" CASCADE;
DROP FUNCTION IF EXISTS privado.guarda_ultimo_responsavel();
DROP FUNCTION IF EXISTS privado.meus_convites();
DROP FUNCTION IF EXISTS privado.aceitar_convite(text);
DROP FUNCTION IF EXISTS privado.ver_convite(text);
DROP FUNCTION IF EXISTS privado.convites(uuid);
DROP FUNCTION IF EXISTS privado.pessoas(uuid);
DROP FUNCTION IF EXISTS privado.pode_ligar(uuid, text, public.papel_empresa);
DROP FUNCTION IF EXISTS privado.pode_dar(uuid, public.papel_empresa);
DROP FUNCTION IF EXISTS privado.tenho_papel(uuid, public.papel_empresa[]);
DROP FUNCTION IF EXISTS privado.sou_admin();
DROP FUNCTION IF EXISTS privado.eu();
DROP TYPE IF EXISTS "public"."papel_empresa";
ALTER TABLE "usuario" DROP COLUMN IF EXISTS "administrador", DROP COLUMN IF EXISTS "criada_por_convite";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
