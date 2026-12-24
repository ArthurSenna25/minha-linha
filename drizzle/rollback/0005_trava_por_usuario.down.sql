-- Desfaz 0005: tira a trava por usuário. Só com OK do dono. Rodar antes do 0004.down.
-- Atenção: volte ANTES o app para uma versão sem comoUsuario(), senão nenhuma tela abre.
DROP POLICY IF EXISTS "usuario_eu" ON "usuario";
DROP POLICY IF EXISTS "linha_do_dono" ON "linha";
DROP POLICY IF EXISTS "parada_do_dono" ON "parada";
DROP POLICY IF EXISTS "evento_do_dono" ON "evento";
DROP POLICY IF EXISTS "endereco_salvo_do_dono" ON "endereco_salvo";
DROP POLICY IF EXISTS "geo_cache_de_todos" ON "geo_cache";
DROP POLICY IF EXISTS "uso_api_do_dono" ON "uso_api";
DROP FUNCTION IF EXISTS privado.creditos_do_dia(date, text);
DROP FUNCTION IF EXISTS privado.chamadas_do_dia(date, text);
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM app_web;
REVOKE SELECT (id, nome, app_navegacao, base_lat, base_lng, base_endereco), UPDATE (app_navegacao, base_lat, base_lng, base_endereco, atualizado_em) ON usuario FROM app_web;
REVOKE UPDATE (usos, ultimo_uso_em) ON geo_cache FROM app_web;
REVOKE USAGE ON SCHEMA public FROM app_web;
DROP SCHEMA IF EXISTS privado;
DROP ROLE IF EXISTS app_web;
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
