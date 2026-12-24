ALTER TABLE "evento" ADD COLUMN "autor_id" text;--> statement-breakpoint
ALTER TABLE "linha" ADD COLUMN "empresa_id" uuid;--> statement-breakpoint
ALTER TABLE "linha" ADD COLUMN "criada_por" text;--> statement-breakpoint
ALTER TABLE "linha" ADD COLUMN "enviada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "linha" ADD COLUMN "enviada_por" text;--> statement-breakpoint
ALTER TABLE "linha" ADD COLUMN "escondida_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "documento" text;--> statement-breakpoint
ALTER TABLE "evento" ADD CONSTRAINT "evento_autor_id_usuario_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linha" ADD CONSTRAINT "linha_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linha" ADD CONSTRAINT "linha_criada_por_usuario_id_fk" FOREIGN KEY ("criada_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linha" ADD CONSTRAINT "linha_enviada_por_usuario_id_fk" FOREIGN KEY ("enviada_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "linha_empresa_dia_uq" ON "linha" USING btree ("empresa_id","data","usuario_id") WHERE "linha"."empresa_id" is not null;--> statement-breakpoint
ALTER TABLE "linha" ADD CONSTRAINT "linha_so_da_empresa" CHECK ("linha"."empresa_id" is not null or ("linha"."criada_por" is null and num_nonnulls("linha"."enviada_em", "linha"."enviada_por", "linha"."escondida_em") = 0));--> statement-breakpoint
ALTER TABLE "linha" ADD CONSTRAINT "linha_empresa_sem_base" CHECK ("linha"."empresa_id" is null or num_nonnulls("linha"."origem_lat", "linha"."origem_lng", "linha"."destino_lat", "linha"."destino_lng") = 0);--> statement-breakpoint
-- ADR-012: linha que a empresa monta e envia. As funções rodam como o dono e devolvem só o necessário.
-- Esta pessoa dirige para esta empresa hoje? Só responde a quem cuida das linhas dela.
CREATE FUNCTION privado.dirige(p_empresa uuid, p_usuario text) RETURNS boolean
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT privado.tenho_papel(p_empresa, '{despachante,responsavel}') AND EXISTS (
		SELECT 1 FROM public.vinculo v
		WHERE v.empresa_id = p_empresa AND v.usuario_id = p_usuario AND v.papel = 'motorista' AND v.ate IS NULL) $$;--> statement-breakpoint
-- Quem dirige para a empresa, mais quem foi desligado mas ainda tem linha neste dia (alguém precisa resolver).
CREATE FUNCTION privado.motoristas_do_dia(p_empresa uuid, p_data date) RETURNS TABLE (usuario_id text, nome text, ativo boolean)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT u.id, u.nome, a.ativo
		FROM public.usuario u CROSS JOIN LATERAL (SELECT EXISTS (
			SELECT 1 FROM public.vinculo v
			WHERE v.empresa_id = p_empresa AND v.usuario_id = u.id AND v.papel = 'motorista' AND v.ate IS NULL) ativo) a
		WHERE privado.tenho_papel(p_empresa, '{despachante,responsavel}')
			AND u.id IN (
				SELECT v.usuario_id FROM public.vinculo v WHERE v.empresa_id = p_empresa AND v.papel = 'motorista' AND v.ate IS NULL
				UNION SELECT l.usuario_id FROM public.linha l WHERE l.empresa_id = p_empresa AND l.data = p_data)
		ORDER BY u.nome, u.id $$;--> statement-breakpoint
-- A política diz QUEM mexe na linha; aqui é O QUE pode mudar nela. Sem identidade = manutenção pelo servidor.
CREATE FUNCTION privado.guarda_linha_da_empresa() RETURNS trigger
	LANGUAGE plpgsql SET search_path = ''
	AS $$
BEGIN
	IF privado.eu() IS NULL THEN
		RETURN NEW;
	END IF;
	IF (NEW.id, NEW.empresa_id, NEW.usuario_id, NEW.data, NEW.criada_por, NEW.criada_em)
			IS DISTINCT FROM (OLD.id, OLD.empresa_id, OLD.usuario_id, OLD.data, OLD.criada_por, OLD.criada_em)
		-- Antes de enviar, e ao trazer de volta, quem despacha não anda com o dia no lugar do motorista.
		OR ((OLD.enviada_em IS NULL OR NEW.enviada_em IS NULL) AND (NEW.status, NEW.encerrada_em) IS DISTINCT FROM (OLD.status, OLD.encerrada_em))
		OR (OLD.enviada_em IS NULL AND NEW.escondida_em IS NOT NULL)
		-- Trazer de volta só vale enquanto o motorista não começou.
		OR (OLD.enviada_em IS NOT NULL AND NEW.enviada_em IS NULL AND (OLD.status <> 'rascunho' OR NEW.enviada_por IS NOT NULL))
		-- Com a linha na mão do motorista, quando e quem enviou não muda, e só ele mexe.
		OR (OLD.enviada_em IS NOT NULL AND NEW.enviada_em IS NOT NULL
			AND ((NEW.enviada_em, NEW.enviada_por) IS DISTINCT FROM (OLD.enviada_em, OLD.enviada_por) OR NEW.usuario_id <> privado.eu()))
	THEN
		RAISE EXCEPTION 'linha_da_empresa' USING ERRCODE = '42501';
	END IF;
	IF NEW.enviada_em IS NULL THEN
		NEW.escondida_em := NULL; -- ao enviar de novo, ela volta a aparecer no celular
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
-- Parada enviada: muda a marcação e o ponto no mapa. Endereço, cliente e número ficam como a empresa mandou.
CREATE FUNCTION privado.guarda_parada_da_empresa() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
BEGIN
	IF privado.eu() IS NOT NULL AND EXISTS (
		SELECT 1 FROM public.linha l WHERE l.id IN (OLD.linha_id, NEW.linha_id) AND l.empresa_id IS NOT NULL
	) THEN
		RAISE EXCEPTION 'parada_da_empresa' USING ERRCODE = '42501';
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE FUNCTION privado.assina_evento() RETURNS trigger
	LANGUAGE plpgsql SET search_path = ''
	AS $$
BEGIN
	NEW.autor_id := coalesce(privado.eu(), NEW.autor_id);
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER linha_da_empresa BEFORE UPDATE ON linha
	FOR EACH ROW WHEN (OLD.empresa_id IS NOT NULL OR NEW.empresa_id IS NOT NULL)
	EXECUTE FUNCTION privado.guarda_linha_da_empresa();--> statement-breakpoint
CREATE TRIGGER parada_da_empresa BEFORE UPDATE ON parada
	FOR EACH ROW WHEN ((NEW.id, NEW.linha_id, NEW.tipo, NEW.texto_original, NEW.cliente, NEW.endereco, NEW.cidade, NEW.observacao, NEW.documento, NEW.ordem, NEW.prioridade, NEW.janela_inicio, NEW.janela_fim)
		IS DISTINCT FROM (OLD.id, OLD.linha_id, OLD.tipo, OLD.texto_original, OLD.cliente, OLD.endereco, OLD.cidade, OLD.observacao, OLD.documento, OLD.ordem, OLD.prioridade, OLD.janela_inicio, OLD.janela_fim))
	EXECUTE FUNCTION privado.guarda_parada_da_empresa();--> statement-breakpoint
CREATE TRIGGER evento_autor BEFORE INSERT ON evento
	FOR EACH ROW EXECUTE FUNCTION privado.assina_evento();--> statement-breakpoint
REVOKE ALL ON FUNCTION privado.dirige(uuid, text), privado.motoristas_do_dia(uuid, date), privado.guarda_linha_da_empresa(), privado.guarda_parada_da_empresa(), privado.assina_evento() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privado.dirige(uuid, text), privado.motoristas_do_dia(uuid, date) TO app_web;--> statement-breakpoint
CREATE POLICY "evento_empresa_ver" ON "evento" AS PERMISSIVE FOR SELECT TO "app_web" USING (exists (select 1 from linha l where l.id = "evento"."linha_id" and l.empresa_id is not null and privado.tenho_papel(l.empresa_id, '{despachante,responsavel}')));--> statement-breakpoint
CREATE POLICY "evento_empresa_anotar" ON "evento" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK (exists (select 1 from linha l where l.id = "evento"."linha_id" and l.empresa_id is not null and privado.tenho_papel(l.empresa_id, '{despachante,responsavel}')));--> statement-breakpoint
CREATE POLICY "linha_enviada_ver" ON "linha" AS PERMISSIVE FOR SELECT TO "app_web" USING ("linha"."usuario_id" = (select current_setting('app.usuario_id', true)) and "linha"."empresa_id" is not null and "linha"."enviada_em" is not null and privado.tenho_papel("linha"."empresa_id", '{motorista}'));--> statement-breakpoint
CREATE POLICY "linha_enviada_marcar" ON "linha" AS PERMISSIVE FOR UPDATE TO "app_web" USING ("linha"."usuario_id" = (select current_setting('app.usuario_id', true)) and "linha"."empresa_id" is not null and "linha"."enviada_em" is not null and privado.tenho_papel("linha"."empresa_id", '{motorista}')) WITH CHECK ("linha"."usuario_id" = (select current_setting('app.usuario_id', true)) and "linha"."empresa_id" is not null and "linha"."enviada_em" is not null and privado.tenho_papel("linha"."empresa_id", '{motorista}'));--> statement-breakpoint
CREATE POLICY "linha_empresa_ver" ON "linha" AS PERMISSIVE FOR SELECT TO "app_web" USING ("linha"."empresa_id" is not null and privado.tenho_papel("linha"."empresa_id", '{despachante,responsavel}'));--> statement-breakpoint
CREATE POLICY "linha_empresa_criar" ON "linha" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("linha"."empresa_id" is not null and privado.tenho_papel("linha"."empresa_id", '{despachante,responsavel}') and "linha"."enviada_em" is null and "linha"."criada_por" = (select current_setting('app.usuario_id', true)) and privado.dirige("linha"."empresa_id", "linha"."usuario_id"));--> statement-breakpoint
CREATE POLICY "linha_empresa_mudar" ON "linha" AS PERMISSIVE FOR UPDATE TO "app_web" USING (("linha"."enviada_em" is null or "linha"."status" = 'rascunho') and "linha"."empresa_id" is not null and privado.tenho_papel("linha"."empresa_id", '{despachante,responsavel}')) WITH CHECK ("linha"."empresa_id" is not null and privado.tenho_papel("linha"."empresa_id", '{despachante,responsavel}') and ("linha"."enviada_em" is null or ("linha"."enviada_por" = (select current_setting('app.usuario_id', true)) and privado.dirige("linha"."empresa_id", "linha"."usuario_id"))));--> statement-breakpoint
CREATE POLICY "linha_empresa_apagar" ON "linha" AS PERMISSIVE FOR DELETE TO "app_web" USING ("linha"."enviada_em" is null and "linha"."empresa_id" is not null and privado.tenho_papel("linha"."empresa_id", '{despachante,responsavel}'));--> statement-breakpoint
CREATE POLICY "parada_empresa_ver" ON "parada" AS PERMISSIVE FOR SELECT TO "app_web" USING (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.empresa_id is not null));--> statement-breakpoint
CREATE POLICY "parada_enviada_marcar" ON "parada" AS PERMISSIVE FOR UPDATE TO "app_web" USING (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true)) and l.empresa_id is not null and l.enviada_em is not null)) WITH CHECK (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true)) and l.empresa_id is not null and l.enviada_em is not null));--> statement-breakpoint
CREATE POLICY "parada_empresa_criar" ON "parada" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("parada"."status" = 'pendente' and "parada"."concluida_em" is null and exists (select 1 from linha l where l.id = "parada"."linha_id" and l.status <> 'encerrada' and l.empresa_id is not null and privado.tenho_papel(l.empresa_id, '{despachante,responsavel}') and privado.dirige(l.empresa_id, l.usuario_id)));--> statement-breakpoint
CREATE POLICY "parada_empresa_apagar" ON "parada" AS PERMISSIVE FOR DELETE TO "app_web" USING (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.enviada_em is null and l.empresa_id is not null and privado.tenho_papel(l.empresa_id, '{despachante,responsavel}')));--> statement-breakpoint
ALTER POLICY "linha_do_dono" ON "linha" TO app_web USING ("linha"."usuario_id" = (select current_setting('app.usuario_id', true)) and "linha"."empresa_id" is null) WITH CHECK ("linha"."usuario_id" = (select current_setting('app.usuario_id', true)) and "linha"."empresa_id" is null);--> statement-breakpoint
ALTER POLICY "parada_do_dono" ON "parada" TO app_web USING (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true)) and l.empresa_id is null)) WITH CHECK (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true)) and l.empresa_id is null));