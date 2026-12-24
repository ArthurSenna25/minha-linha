-- Desfaz 0004: apaga o registro de segurança e o bloqueio de conta. Só com OK do dono. Rodar antes do 0003.down.
-- Atenção: conta bloqueada volta a poder entrar.
DROP TABLE IF EXISTS "evento_seguranca";
DROP TYPE IF EXISTS "public"."tipo_evento_seguranca";
ALTER TABLE "usuario" DROP COLUMN IF EXISTS "bloqueado_em";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
