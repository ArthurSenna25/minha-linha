-- Defesa em profundidade além do RLS sem policies: os papéis públicos do
-- Supabase (anon, authenticated) não recebem nenhum privilégio nas nossas
-- tabelas, nem nas que forem criadas depois pelo dono do schema.
-- O bloco checa se o papel existe para a migração rodar também em Postgres
-- sem esses papéis (testes com PGlite).
DO $$
DECLARE
	papel text;
	tabela text;
BEGIN
	FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
		IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
			FOREACH tabela IN ARRAY ARRAY['usuario', 'sessao', 'conta', 'verificacao', 'linha', 'parada', 'evento', 'endereco_salvo', 'limite_tentativa'] LOOP
				EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', tabela, papel);
			END LOOP;
			EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', papel);
			EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', papel);
			EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', papel);
		END IF;
	END LOOP;
END
$$;
