-- Desfaz 0010: apaga a frota, os vencimentos e os resumos dos dias já limpos (não há como refazer). As linhas ficam. Só com OK do dono. Rodar antes do 0009.down.
-- Atenção: volte ANTES o app para a versão sem o painel do dono.
DROP TRIGGER IF EXISTS vinculo_solta_frota ON "vinculo";
CREATE OR REPLACE FUNCTION privado.limpar_dados_da_empresa() RETURNS integer
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
DECLARE
	v_linhas integer;
BEGIN
	DELETE FROM public.linha WHERE empresa_id IS NOT NULL AND data < (now() AT TIME ZONE 'America/Sao_Paulo')::date - 90;
	GET DIAGNOSTICS v_linhas = ROW_COUNT;
	DELETE FROM public.servico s WHERE s.criado_em < now() - interval '90 days'
		AND NOT EXISTS (SELECT 1 FROM public.parada p WHERE p.servico_id = s.id);
	RETURN v_linhas;
END
$$;
DROP FUNCTION IF EXISTS privado.solta_frota(), privado.resultado_por_dia(uuid, date, date), privado.conta_paradas(uuid, date, date), privado.clientes_que_falham(uuid, date, date, public.tipo_parada), privado.resultado_do_motorista(uuid, text, date, date), privado.sinais_do_dia(uuid, date, integer);
DROP TABLE IF EXISTS "vencimento", "uso_veiculo", "veiculo", "resumo_dia";
DROP TYPE IF EXISTS "documento_vencimento", "situacao_veiculo", "situacao_resumo";
DROP FUNCTION IF EXISTS privado.empresas_que_respondo();
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
