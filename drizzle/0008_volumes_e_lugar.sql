ALTER TABLE "parada" ADD COLUMN "volumes" integer;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "lugar" text;--> statement-breakpoint
ALTER TABLE "parada" ADD CONSTRAINT "parada_volumes" CHECK ("parada"."volumes" is null or "parada"."volumes" between 1 and 9999);--> statement-breakpoint
ALTER TABLE "parada" ADD CONSTRAINT "parada_lugar" CHECK ("parada"."lugar" is null or "parada"."lugar" ~ '^((frente|meio|fundo)( (esquerda|direita))?|esquerda|direita)$');--> statement-breakpoint
-- Volumes vêm da empresa: entram na lista do que o motorista não muda. O lugar no caminhão fica de fora de propósito: quem diz é ele.
DROP TRIGGER parada_da_empresa ON parada;--> statement-breakpoint
CREATE TRIGGER parada_da_empresa BEFORE UPDATE ON parada
	FOR EACH ROW WHEN ((NEW.id, NEW.linha_id, NEW.tipo, NEW.texto_original, NEW.cliente, NEW.endereco, NEW.cidade, NEW.observacao, NEW.documento, NEW.volumes, NEW.ordem, NEW.prioridade, NEW.janela_inicio, NEW.janela_fim)
		IS DISTINCT FROM (OLD.id, OLD.linha_id, OLD.tipo, OLD.texto_original, OLD.cliente, OLD.endereco, OLD.cidade, OLD.observacao, OLD.documento, OLD.volumes, OLD.ordem, OLD.prioridade, OLD.janela_inicio, OLD.janela_fim))
	EXECUTE FUNCTION privado.guarda_parada_da_empresa();
