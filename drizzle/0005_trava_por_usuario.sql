-- ADR-010: a trava por usuário. `app_web` é o papel que o app assume em cada transação
-- (lib/db/como-usuario.ts). Não faz login, não tem senha e respeita o RLS: só enxerga as
-- linhas do usuário informado em app.usuario_id. As tabelas do login ficam sem acesso.
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_web') THEN
		CREATE ROLE app_web NOLOGIN;
	END IF;
	-- Quem conecta precisa poder assumir o papel, sem herdar nada dele.
	EXECUTE format('GRANT app_web TO %I WITH INHERIT FALSE, SET TRUE', current_user);
END
$$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO app_web;--> statement-breakpoint
GRANT SELECT (id, nome, app_navegacao, base_lat, base_lng, base_endereco) ON usuario TO app_web;--> statement-breakpoint
GRANT UPDATE (app_navegacao, base_lat, base_lng, base_endereco, atualizado_em) ON usuario TO app_web;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON linha, parada TO app_web;--> statement-breakpoint
GRANT SELECT, INSERT ON evento TO app_web;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON endereco_salvo, uso_api TO app_web;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (usos, ultimo_uso_em) ON geo_cache TO app_web;--> statement-breakpoint
-- A cota grátis é de todos, mas cada um só enxerga o próprio gasto: estas funções devolvem só a soma.
CREATE SCHEMA privado;--> statement-breakpoint
REVOKE ALL ON SCHEMA privado FROM PUBLIC;--> statement-breakpoint
GRANT USAGE ON SCHEMA privado TO app_web;--> statement-breakpoint
CREATE FUNCTION privado.creditos_do_dia(p_dia date, p_provedor text) RETURNS numeric
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT coalesce(sum(creditos), 0) FROM public.uso_api WHERE dia = p_dia AND provedor = p_provedor $$;--> statement-breakpoint
CREATE FUNCTION privado.chamadas_do_dia(p_dia date, p_provedor text) RETURNS bigint
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT coalesce(sum(chamadas), 0)::bigint FROM public.uso_api WHERE dia = p_dia AND provedor = p_provedor $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION privado.creditos_do_dia(date, text), privado.chamadas_do_dia(date, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privado.creditos_do_dia(date, text), privado.chamadas_do_dia(date, text) TO app_web;--> statement-breakpoint
CREATE POLICY "endereco_salvo_do_dono" ON "endereco_salvo" AS PERMISSIVE FOR ALL TO "app_web" USING ("endereco_salvo"."usuario_id" = (select current_setting('app.usuario_id', true))) WITH CHECK ("endereco_salvo"."usuario_id" = (select current_setting('app.usuario_id', true)));--> statement-breakpoint
CREATE POLICY "evento_do_dono" ON "evento" AS PERMISSIVE FOR ALL TO "app_web" USING (exists (select 1 from linha l where l.id = "evento"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true)))) WITH CHECK (exists (select 1 from linha l where l.id = "evento"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true))));--> statement-breakpoint
CREATE POLICY "geo_cache_de_todos" ON "geo_cache" AS PERMISSIVE FOR ALL TO "app_web" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "linha_do_dono" ON "linha" AS PERMISSIVE FOR ALL TO "app_web" USING ("linha"."usuario_id" = (select current_setting('app.usuario_id', true))) WITH CHECK ("linha"."usuario_id" = (select current_setting('app.usuario_id', true)));--> statement-breakpoint
CREATE POLICY "parada_do_dono" ON "parada" AS PERMISSIVE FOR ALL TO "app_web" USING (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true)))) WITH CHECK (exists (select 1 from linha l where l.id = "parada"."linha_id" and l.usuario_id = (select current_setting('app.usuario_id', true))));--> statement-breakpoint
CREATE POLICY "uso_api_do_dono" ON "uso_api" AS PERMISSIVE FOR ALL TO "app_web" USING ("uso_api"."usuario_id" = (select current_setting('app.usuario_id', true))) WITH CHECK ("uso_api"."usuario_id" = (select current_setting('app.usuario_id', true)));--> statement-breakpoint
CREATE POLICY "usuario_eu" ON "usuario" AS PERMISSIVE FOR ALL TO "app_web" USING ("usuario"."id" = (select current_setting('app.usuario_id', true))) WITH CHECK ("usuario"."id" = (select current_setting('app.usuario_id', true)));
