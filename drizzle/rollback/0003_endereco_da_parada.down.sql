-- Desfaz 0003: apaga o endereço conferido das paradas. Só com OK do dono. Rodar antes do 0002.down.
ALTER TABLE "parada" DROP COLUMN IF EXISTS "endereco";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
