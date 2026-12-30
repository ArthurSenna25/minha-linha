CREATE TYPE "public"."documento_vencimento" AS ENUM('cnh', 'toxicologico', 'curso', 'licenciamento', 'tacografo', 'seguro', 'revisao');--> statement-breakpoint
CREATE TYPE "public"."situacao_resumo" AS ENUM('feita', 'nao_deu', 'sem_marcar');--> statement-breakpoint
CREATE TYPE "public"."situacao_veiculo" AS ENUM('rodando', 'oficina');--> statement-breakpoint
CREATE TABLE "resumo_dia" (
	"empresa_id" uuid NOT NULL,
	"data" date NOT NULL,
	"cidade" text NOT NULL,
	"tipo" "tipo_parada" NOT NULL,
	"situacao" "situacao_resumo" NOT NULL,
	"motivo" text NOT NULL,
	"n" integer NOT NULL,
	"com_horario" integer NOT NULL,
	"no_horario" integer NOT NULL,
	"resolvidas" integer NOT NULL,
	"dias_resolver" integer NOT NULL,
	CONSTRAINT "resumo_dia_empresa_id_data_cidade_tipo_situacao_motivo_pk" PRIMARY KEY("empresa_id","data","cidade","tipo","situacao","motivo"),
	CONSTRAINT "resumo_dia_n" CHECK ("resumo_dia"."n" > 0)
);
--> statement-breakpoint
ALTER TABLE "resumo_dia" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "uso_veiculo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"veiculo_id" uuid NOT NULL,
	"usuario_id" text NOT NULL,
	"desde" timestamp with time zone DEFAULT now() NOT NULL,
	"ate" timestamp with time zone,
	CONSTRAINT "uso_veiculo_periodo" CHECK ("uso_veiculo"."ate" is null or "uso_veiculo"."ate" >= "uso_veiculo"."desde")
);
--> statement-breakpoint
ALTER TABLE "uso_veiculo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "veiculo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"placa" text NOT NULL,
	"tipo" text NOT NULL,
	"situacao" "situacao_veiculo" DEFAULT 'rodando' NOT NULL,
	"saiu_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "veiculo_empresa_uq" UNIQUE("id","empresa_id"),
	CONSTRAINT "veiculo_placa" CHECK ("veiculo"."placa" ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
	CONSTRAINT "veiculo_tipo" CHECK (length("veiculo"."tipo") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "veiculo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "vencimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"veiculo_id" uuid,
	"usuario_id" text,
	"documento" "documento_vencimento" NOT NULL,
	"vence" date NOT NULL,
	CONSTRAINT "vencimento_de_quem" CHECK (("vencimento"."usuario_id" is not null and "vencimento"."veiculo_id" is null and "vencimento"."documento" in ('cnh', 'toxicologico', 'curso')) or ("vencimento"."veiculo_id" is not null and "vencimento"."usuario_id" is null and "vencimento"."documento" in ('licenciamento', 'tacografo', 'seguro', 'revisao')))
);
--> statement-breakpoint
ALTER TABLE "vencimento" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "resumo_dia" ADD CONSTRAINT "resumo_dia_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uso_veiculo" ADD CONSTRAINT "uso_veiculo_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uso_veiculo" ADD CONSTRAINT "uso_veiculo_veiculo_fk" FOREIGN KEY ("veiculo_id","empresa_id") REFERENCES "public"."veiculo"("id","empresa_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veiculo" ADD CONSTRAINT "veiculo_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vencimento" ADD CONSTRAINT "vencimento_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vencimento" ADD CONSTRAINT "vencimento_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vencimento" ADD CONSTRAINT "vencimento_veiculo_fk" FOREIGN KEY ("veiculo_id","empresa_id") REFERENCES "public"."veiculo"("id","empresa_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uso_veiculo_ativo_uq" ON "uso_veiculo" USING btree ("veiculo_id") WHERE "uso_veiculo"."ate" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "uso_veiculo_motorista_uq" ON "uso_veiculo" USING btree ("empresa_id","usuario_id") WHERE "uso_veiculo"."ate" is null;--> statement-breakpoint
CREATE INDEX "uso_veiculo_usuario_idx" ON "uso_veiculo" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "veiculo_placa_uq" ON "veiculo" USING btree ("empresa_id","placa") WHERE "veiculo"."saiu_em" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "vencimento_veiculo_uq" ON "vencimento" USING btree ("veiculo_id","documento") WHERE "vencimento"."veiculo_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "vencimento_motorista_uq" ON "vencimento" USING btree ("empresa_id","usuario_id","documento") WHERE "vencimento"."usuario_id" is not null;--> statement-breakpoint
CREATE INDEX "vencimento_usuario_idx" ON "vencimento" USING btree ("usuario_id");--> statement-breakpoint
-- ADR-015: painel do dono. As empresas em que quem está usando é o responsável; as políticas abaixo perguntam uma vez por consulta.
CREATE FUNCTION privado.empresas_que_respondo() RETURNS uuid[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT coalesce(array_agg(v.empresa_id), '{}') FROM public.vinculo v JOIN public.empresa e ON e.id = v.empresa_id
		WHERE v.usuario_id = privado.eu() AND v.ate IS NULL AND v.papel = 'responsavel' AND e.suspensa_em IS NULL $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION privado.empresas_que_respondo() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privado.empresas_que_respondo() TO app_web;--> statement-breakpoint
CREATE POLICY "uso_veiculo_ver" ON "uso_veiculo" AS PERMISSIVE FOR SELECT TO "app_web" USING ("uso_veiculo"."empresa_id" = any ((select privado.empresas_que_despacho())::uuid[]));--> statement-breakpoint
CREATE POLICY "uso_veiculo_dar" ON "uso_veiculo" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("uso_veiculo"."ate" is null and "uso_veiculo"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]) and ("uso_veiculo"."usuario_id" is null or privado.dirige("uso_veiculo"."empresa_id", "uso_veiculo"."usuario_id")));--> statement-breakpoint
CREATE POLICY "uso_veiculo_encerrar" ON "uso_veiculo" AS PERMISSIVE FOR UPDATE TO "app_web" USING ("uso_veiculo"."ate" is null and "uso_veiculo"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[])) WITH CHECK ("uso_veiculo"."ate" is not null and "uso_veiculo"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]));--> statement-breakpoint
CREATE POLICY "veiculo_ver" ON "veiculo" AS PERMISSIVE FOR SELECT TO "app_web" USING ("veiculo"."empresa_id" = any ((select privado.empresas_que_despacho())::uuid[]));--> statement-breakpoint
CREATE POLICY "veiculo_criar" ON "veiculo" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("veiculo"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]));--> statement-breakpoint
CREATE POLICY "veiculo_mudar" ON "veiculo" AS PERMISSIVE FOR UPDATE TO "app_web" USING ("veiculo"."saiu_em" is null and "veiculo"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[])) WITH CHECK ("veiculo"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]));--> statement-breakpoint
CREATE POLICY "vencimento_ver" ON "vencimento" AS PERMISSIVE FOR SELECT TO "app_web" USING ("vencimento"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]));--> statement-breakpoint
CREATE POLICY "vencimento_veiculo_ver" ON "vencimento" AS PERMISSIVE FOR SELECT TO "app_web" USING ("vencimento"."veiculo_id" is not null and "vencimento"."empresa_id" = any ((select privado.empresas_que_despacho())::uuid[]));--> statement-breakpoint
CREATE POLICY "vencimento_meu_ver" ON "vencimento" AS PERMISSIVE FOR SELECT TO "app_web" USING ("vencimento"."usuario_id" = (select current_setting('app.usuario_id', true)));--> statement-breakpoint
CREATE POLICY "vencimento_anotar" ON "vencimento" AS PERMISSIVE FOR INSERT TO "app_web" WITH CHECK ("vencimento"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]) and ("vencimento"."usuario_id" is null or privado.dirige("vencimento"."empresa_id", "vencimento"."usuario_id")));--> statement-breakpoint
CREATE POLICY "vencimento_mudar" ON "vencimento" AS PERMISSIVE FOR UPDATE TO "app_web" USING ("vencimento"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[])) WITH CHECK ("vencimento"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]));--> statement-breakpoint
CREATE POLICY "vencimento_apagar" ON "vencimento" AS PERMISSIVE FOR DELETE TO "app_web" USING ("vencimento"."empresa_id" = any ((select privado.empresas_que_respondo())::uuid[]));--> statement-breakpoint
-- Veículo não se apaga: sai da frota. O resumo não tem GRANT nenhum: só a limpeza escreve e só a função abaixo lê.
GRANT SELECT, INSERT, UPDATE (placa, tipo, situacao, saiu_em) ON veiculo TO app_web;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (ate) ON uso_veiculo TO app_web;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (vence), DELETE ON vencimento TO app_web;--> statement-breakpoint
-- Saiu da empresa (ou deixou de dirigir): devolve o veículo e as datas dos documentos dele somem.
CREATE FUNCTION privado.solta_frota() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
BEGIN
	UPDATE public.uso_veiculo SET ate = now() WHERE empresa_id = NEW.empresa_id AND usuario_id = NEW.usuario_id AND ate IS NULL;
	DELETE FROM public.vencimento WHERE empresa_id = NEW.empresa_id AND usuario_id = NEW.usuario_id;
	RETURN NULL;
END
$$;--> statement-breakpoint
CREATE TRIGGER vinculo_solta_frota AFTER UPDATE OF ate ON vinculo
	FOR EACH ROW WHEN (OLD.papel = 'motorista' AND OLD.ate IS NULL AND NEW.ate IS NOT NULL)
	EXECUTE FUNCTION privado.solta_frota();--> statement-breakpoint
-- As contas de cada dia das linhas enviadas, sem cliente, endereço nem motorista. Uso interno: não confere papel.
-- Motivo fora da lista do app vira "Outro motivo": é o que sobra para sempre, e não pode levar texto escrito à mão.
CREATE FUNCTION privado.conta_paradas(p_empresa uuid, p_de date, p_ate date) RETURNS SETOF public.resumo_dia
	LANGUAGE sql STABLE SET search_path = ''
	AS $$ SELECT l.empresa_id, l.data, coalesce(trim(p.cidade), ''), p.tipo,
			(CASE WHEN p.status IN ('feita', 'nao_deu') THEN p.status::text ELSE 'sem_marcar' END)::public.situacao_resumo AS sit,
			CASE WHEN p.status <> 'nao_deu' THEN ''
				WHEN p.motivo_nao_deu IN ('Cliente ausente', 'Fechado', 'Endereço errado', 'Recusou', 'Sem tempo') THEN p.motivo_nao_deu
				ELSE 'Outro motivo' END AS mot,
			count(*)::int, count(p.janela_fim)::int,
			(count(*) FILTER (WHERE p.status = 'feita' AND (p.concluida_em AT TIME ZONE 'America/Sao_Paulo') <= l.data + p.janela_fim))::int,
			count(r.dias)::int, coalesce(sum(r.dias), 0)::int
		FROM public.linha l JOIN public.parada p ON p.linha_id = l.id
			-- Da parada que não foi feita até ela sair de novo, ou voltar para o remetente.
			LEFT JOIN LATERAL (
				SELECT CASE WHEN d.saiu IS NOT NULL THEN greatest(d.saiu - l.data, 0) END AS dias FROM (SELECT coalesce(
					(SELECT ln.data FROM public.parada n JOIN public.linha ln ON ln.id = n.linha_id WHERE n.servico_id = p.servico_id AND n.tentativa = p.tentativa + 1),
					(SELECT (s.destino_em AT TIME ZONE 'America/Sao_Paulo')::date FROM public.servico s WHERE s.id = p.servico_id AND s.destino = 'remetente')
				) AS saiu) d) r ON p.status <> 'feita'
		WHERE l.empresa_id IS NOT NULL AND (p_empresa IS NULL OR l.empresa_id = p_empresa) AND l.enviada_em IS NOT NULL AND l.data BETWEEN p_de AND p_ate
		GROUP BY l.empresa_id, l.data, coalesce(trim(p.cidade), ''), p.tipo, sit, mot $$;--> statement-breakpoint
-- O que ainda está guardado mais o que já virou resumo.
CREATE FUNCTION privado.resultado_por_dia(p_empresa uuid, p_de date, p_ate date) RETURNS SETOF public.resumo_dia
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT * FROM (
			SELECT * FROM privado.conta_paradas(p_empresa, p_de, p_ate)
			UNION ALL SELECT * FROM public.resumo_dia d WHERE d.empresa_id = p_empresa AND d.data BETWEEN p_de AND p_ate) t
		WHERE (SELECT privado.tenho_papel(p_empresa, '{despachante,responsavel}')) $$;--> statement-breakpoint
-- Clientes em que mais se perdeu viagem. Só existe enquanto as linhas estão guardadas.
CREATE FUNCTION privado.clientes_que_falham(p_empresa uuid, p_de date, p_ate date, p_tipo public.tipo_parada) RETURNS TABLE (cliente text, cidade text, visitas integer, perdidas integer)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT min(trim(p.cliente)), coalesce(min(trim(p.cidade)), ''), count(*)::int, (count(*) FILTER (WHERE p.status = 'nao_deu'))::int AS perdidas
		FROM public.linha l JOIN public.parada p ON p.linha_id = l.id
		WHERE (SELECT privado.tenho_papel(p_empresa, '{despachante,responsavel}'))
			AND l.empresa_id = p_empresa AND l.enviada_em IS NOT NULL AND l.data BETWEEN p_de AND p_ate
			AND p.status IN ('feita', 'nao_deu') AND trim(p.cliente) <> '' AND (p_tipo IS NULL OR p.tipo = p_tipo)
		GROUP BY lower(trim(p.cliente)), lower(trim(p.cidade))
		HAVING count(*) FILTER (WHERE p.status = 'nao_deu') > 1
		ORDER BY perdidas DESC, 3, 1 LIMIT 10 $$;--> statement-breakpoint
-- Para a página de um motorista: o dele e o da equipe em cada cidade, para comparar igual com igual.
CREATE FUNCTION privado.resultado_do_motorista(p_empresa uuid, p_usuario text, p_de date, p_ate date) RETURNS TABLE (dele boolean, cidade text, situacao text, motivo text, n integer)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT l.usuario_id = p_usuario, coalesce(min(trim(p.cidade)), ''),
			CASE WHEN p.status IN ('feita', 'nao_deu') THEN p.status::text ELSE 'sem_marcar' END AS sit,
			CASE WHEN p.status = 'nao_deu' THEN coalesce(p.motivo_nao_deu, '') ELSE '' END AS mot, count(*)::int
		FROM public.linha l JOIN public.parada p ON p.linha_id = l.id
		WHERE (SELECT privado.tenho_papel(p_empresa, '{despachante,responsavel}'))
			AND l.empresa_id = p_empresa AND l.enviada_em IS NOT NULL AND l.data BETWEEN p_de AND p_ate
		GROUP BY 1, lower(trim(p.cidade)), sit, mot $$;--> statement-breakpoint
-- O que a tela Hoje do responsável precisa além do dia: há quanto tempo cada um marcou, dias que ninguém fechou,
-- baixa atrasada (só para quem usa a baixa), convite esperando o "é ele?" e quantos são responsáveis.
CREATE FUNCTION privado.sinais_do_dia(p_empresa uuid, p_hoje date, p_dias_baixa integer) RETURNS jsonb
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT jsonb_build_object(
			'paradoHa', (SELECT coalesce(jsonb_object_agg(l.id, (SELECT floor(extract(epoch FROM now() - max(e.criado_em)) / 60)::int FROM public.evento e
					WHERE e.linha_id = l.id AND e.tipo IN ('rota_iniciada', 'dia_reaberto', 'feita', 'nao_deu', 'pulada', 'desfeita'))), '{}')
				FROM public.linha l WHERE l.empresa_id = p_empresa AND l.data = p_hoje AND l.status = 'em_rota'),
			'abertas', (SELECT coalesce(jsonb_agg(jsonb_build_object('data', l.data, 'motoristaId', l.usuario_id, 'quem', u.nome, 'semMarcar',
					(SELECT count(*) FROM public.parada p WHERE p.linha_id = l.id AND p.status IN ('pendente', 'pulada'))) ORDER BY l.data DESC, u.nome), '[]')
				FROM public.linha l JOIN public.usuario u ON u.id = l.usuario_id
				WHERE l.empresa_id = p_empresa AND l.enviada_em IS NOT NULL AND l.status <> 'encerrada' AND l.data BETWEEN p_hoje - 7 AND p_hoje - 1),
			'semBaixa', (SELECT count(*) FROM public.servico s JOIN public.parada p ON p.servico_id = s.id AND p.status = 'feita' JOIN public.linha l ON l.id = p.linha_id
				WHERE s.empresa_id = p_empresa AND s.baixa_em IS NULL AND l.data < p_hoje - p_dias_baixa
					AND EXISTS (SELECT 1 FROM public.servico b WHERE b.empresa_id = p_empresa AND b.baixa_em IS NOT NULL)),
			'confirmar', (SELECT count(*) FROM public.link_acesso c WHERE c.empresa_id = p_empresa AND c.aceito_por IS NOT NULL AND c.encerrado_em IS NULL),
			'responsaveis', (SELECT count(*) FROM public.vinculo v WHERE v.empresa_id = p_empresa AND v.papel = 'responsavel' AND v.ate IS NULL))
		WHERE (SELECT privado.tenho_papel(p_empresa, '{responsavel}')) $$;--> statement-breakpoint
-- A limpeza dos 90 dias agora guarda as contas antes de apagar. A trava faz a segunda, se houver, esperar: nada conta duas vezes.
CREATE OR REPLACE FUNCTION privado.limpar_dados_da_empresa() RETURNS integer
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
DECLARE
	v_limite date := (now() AT TIME ZONE 'America/Sao_Paulo')::date - 91;
	v_linhas integer;
BEGIN
	PERFORM pg_advisory_xact_lock(hashtext('limpar_dados_da_empresa'));
	INSERT INTO public.resumo_dia AS d SELECT * FROM privado.conta_paradas(NULL, '2000-01-01', v_limite)
		ON CONFLICT (empresa_id, data, cidade, tipo, situacao, motivo) DO UPDATE SET n = d.n + excluded.n, com_horario = d.com_horario + excluded.com_horario,
			no_horario = d.no_horario + excluded.no_horario, resolvidas = d.resolvidas + excluded.resolvidas, dias_resolver = d.dias_resolver + excluded.dias_resolver;
	DELETE FROM public.linha WHERE empresa_id IS NOT NULL AND data <= v_limite;
	GET DIAGNOSTICS v_linhas = ROW_COUNT;
	DELETE FROM public.servico s WHERE s.criado_em < now() - interval '90 days'
		AND NOT EXISTS (SELECT 1 FROM public.parada p WHERE p.servico_id = s.id);
	-- Quem dirigia qual veículo: um ano depois de devolver.
	DELETE FROM public.uso_veiculo WHERE ate < now() - interval '1 year';
	RETURN v_linhas;
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION privado.solta_frota(), privado.conta_paradas(uuid, date, date), privado.resultado_por_dia(uuid, date, date), privado.clientes_que_falham(uuid, date, date, public.tipo_parada), privado.resultado_do_motorista(uuid, text, date, date), privado.sinais_do_dia(uuid, date, integer) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privado.resultado_por_dia(uuid, date, date), privado.clientes_que_falham(uuid, date, date, public.tipo_parada), privado.resultado_do_motorista(uuid, text, date, date), privado.sinais_do_dia(uuid, date, integer) TO app_web;
