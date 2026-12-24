-- Desfaz 0007: APAGA as linhas que as empresas montaram (paradas e eventos junto). Só com OK do dono. Rodar antes do 0006.down.
-- Atenção: volte ANTES o app para uma versão sem o painel. As linhas próprias dos motoristas não mudam.
DELETE FROM "linha" WHERE "empresa_id" IS NOT NULL;
DROP TRIGGER IF EXISTS linha_da_empresa ON "linha";
DROP TRIGGER IF EXISTS parada_da_empresa ON "parada";
DROP TRIGGER IF EXISTS evento_autor ON "evento";
DROP POLICY IF EXISTS "parada_empresa_ver" ON "parada";
DROP POLICY IF EXISTS "parada_enviada_marcar" ON "parada";
DROP POLICY IF EXISTS "parada_empresa_criar" ON "parada";
DROP POLICY IF EXISTS "parada_empresa_apagar" ON "parada";
DROP POLICY IF EXISTS "evento_empresa_ver" ON "evento";
DROP POLICY IF EXISTS "evento_empresa_anotar" ON "evento";
DROP POLICY IF EXISTS "linha_enviada_ver" ON "linha";
DROP POLICY IF EXISTS "linha_enviada_marcar" ON "linha";
DROP POLICY IF EXISTS "linha_empresa_ver" ON "linha";
DROP POLICY IF EXISTS "linha_empresa_criar" ON "linha";
DROP POLICY IF EXISTS "linha_empresa_mudar" ON "linha";
DROP POLICY IF EXISTS "linha_empresa_apagar" ON "linha";
ALTER POLICY "linha_do_dono" ON "linha" USING ("usuario_id" = (select current_setting('app.usuario_id', true))) WITH CHECK ("usuario_id" = (select current_setting('app.usuario_id', true)));
ALTER POLICY "parada_do_dono" ON "parada" USING (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true)))) WITH CHECK (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true))));
DROP FUNCTION IF EXISTS privado.guarda_linha_da_empresa();
DROP FUNCTION IF EXISTS privado.guarda_parada_da_empresa();
DROP FUNCTION IF EXISTS privado.assina_evento();
DROP FUNCTION IF EXISTS privado.motoristas_do_dia(uuid, date);
DROP FUNCTION IF EXISTS privado.dirige(uuid, text);
ALTER TABLE "linha" DROP COLUMN IF EXISTS "empresa_id", DROP COLUMN IF EXISTS "criada_por", DROP COLUMN IF EXISTS "enviada_em", DROP COLUMN IF EXISTS "enviada_por", DROP COLUMN IF EXISTS "escondida_em";
ALTER TABLE "parada" DROP COLUMN IF EXISTS "documento";
ALTER TABLE "evento" DROP COLUMN IF EXISTS "autor_id";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
