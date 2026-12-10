-- Desfaz 0002: apaga cache de endereços, contador de créditos e as colunas
-- de horário/prioridade. Só com OK do dono. Rodar antes do 0001.down.
DROP TABLE IF EXISTS "uso_api";
DROP TABLE IF EXISTS "geo_cache";
ALTER TABLE "parada" DROP CONSTRAINT IF EXISTS "parada_janela";
ALTER TABLE "parada" DROP COLUMN IF EXISTS "atualizada_em";
ALTER TABLE "parada" DROP COLUMN IF EXISTS "janela_fim";
ALTER TABLE "parada" DROP COLUMN IF EXISTS "janela_inicio";
ALTER TABLE "parada" DROP COLUMN IF EXISTS "prioridade";
ALTER TABLE "linha" DROP COLUMN IF EXISTS "atualizada_em";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
