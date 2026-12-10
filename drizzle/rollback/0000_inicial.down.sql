-- Desfaz 0000: apaga TODAS as tabelas do app e os dados delas.
-- Só com OK do dono e backup conferido. Rodar depois do 0001.down.
DROP TABLE IF EXISTS "evento";
DROP TABLE IF EXISTS "parada";
DROP TABLE IF EXISTS "linha";
DROP TABLE IF EXISTS "endereco_salvo";
DROP TABLE IF EXISTS "sessao";
DROP TABLE IF EXISTS "conta";
DROP TABLE IF EXISTS "verificacao";
DROP TABLE IF EXISTS "limite_tentativa";
DROP TABLE IF EXISTS "usuario";
DROP TYPE IF EXISTS "app_navegacao";
DROP TYPE IF EXISTS "qualidade_geo";
DROP TYPE IF EXISTS "status_linha";
DROP TYPE IF EXISTS "status_parada";
DROP TYPE IF EXISTS "tipo_parada";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
