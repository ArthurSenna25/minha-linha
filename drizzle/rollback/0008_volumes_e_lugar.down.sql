-- Desfaz 0008: apaga os volumes e o lugar no caminhão de todas as paradas. Só com OK do dono. Rodar antes do 0007.down.
-- Atenção: volte ANTES o app para a versão sem estes campos.
DROP TRIGGER IF EXISTS parada_da_empresa ON "parada";
CREATE TRIGGER parada_da_empresa BEFORE UPDATE ON parada
	FOR EACH ROW WHEN ((NEW.id, NEW.linha_id, NEW.tipo, NEW.texto_original, NEW.cliente, NEW.endereco, NEW.cidade, NEW.observacao, NEW.documento, NEW.ordem, NEW.prioridade, NEW.janela_inicio, NEW.janela_fim)
		IS DISTINCT FROM (OLD.id, OLD.linha_id, OLD.tipo, OLD.texto_original, OLD.cliente, OLD.endereco, OLD.cidade, OLD.observacao, OLD.documento, OLD.ordem, OLD.prioridade, OLD.janela_inicio, OLD.janela_fim))
	EXECUTE FUNCTION privado.guarda_parada_da_empresa();
ALTER TABLE "parada" DROP COLUMN IF EXISTS "volumes", DROP COLUMN IF EXISTS "lugar";
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
