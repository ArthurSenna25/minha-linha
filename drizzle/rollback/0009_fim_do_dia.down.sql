-- Desfaz 0009: apaga os serviços da empresa (destinos, baixas e a ligação entre tentativas). As paradas ficam. Só com OK do dono. Rodar antes do 0008.down.
-- Atenção: volte ANTES o app para a versão sem o fim do dia.
DROP TRIGGER IF EXISTS linha_abre_servicos ON "linha";
DROP TRIGGER IF EXISTS parada_servico ON "parada";
DROP TRIGGER IF EXISTS parada_mesmo_servico ON "parada";
ALTER TABLE "parada" DROP COLUMN IF EXISTS "servico_id", DROP COLUMN IF EXISTS "tentativa";
DROP TABLE IF EXISTS "servico";
DROP TYPE IF EXISTS "destino_servico";
DROP FUNCTION IF EXISTS privado.abre_servicos(), privado.liga_servico(), privado.guarda_servico_da_parada(), privado.assina_servico(), privado.empresas_que_despacho(), privado.pendencias(uuid, date), privado.nome_na_empresa(uuid, text), privado.limpar_dados_da_empresa();
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
