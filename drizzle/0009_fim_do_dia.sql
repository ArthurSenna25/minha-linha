CREATE TYPE "public"."destino_servico" AS ENUM('base', 'remetente');--> statement-breakpoint
CREATE TABLE "servico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"destino" "destino_servico",
	"destino_em" timestamp with time zone,
	"destino_por" text,
	"baixa_em" timestamp with time zone,
	"baixa_por" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "servico" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "servico_id" uuid;--> statement-breakpoint
ALTER TABLE "parada" ADD COLUMN "tentativa" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "servico" ADD CONSTRAINT "servico_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servico" ADD CONSTRAINT "servico_destino_por_usuario_id_fk" FOREIGN KEY ("destino_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servico" ADD CONSTRAINT "servico_baixa_por_usuario_id_fk" FOREIGN KEY ("baixa_por") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "servico_empresa_destino_idx" ON "servico" USING btree ("empresa_id","destino");--> statement-breakpoint
CREATE INDEX "servico_criado_idx" ON "servico" USING btree ("criado_em");--> statement-breakpoint
ALTER TABLE "parada" ADD CONSTRAINT "parada_servico_id_servico_id_fk" FOREIGN KEY ("servico_id") REFERENCES "public"."servico"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "parada_servico_tentativa_uq" ON "parada" USING btree ("servico_id","tentativa");--> statement-breakpoint
CREATE INDEX "parada_pendencia_idx" ON "parada" USING btree ("servico_id") WHERE "parada"."servico_id" is not null and "parada"."status" <> 'feita';--> statement-breakpoint
ALTER TABLE "parada" ADD CONSTRAINT "parada_tentativa" CHECK ("parada"."tentativa" = 1 or ("parada"."tentativa" > 1 and "parada"."servico_id" is not null));--> statement-breakpoint
-- As empresas em que quem está usando cuida das linhas. A política do serviço pergunta isto uma vez por consulta.
CREATE FUNCTION privado.empresas_que_despacho() RETURNS uuid[]
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT coalesce(array_agg(DISTINCT v.empresa_id), '{}') FROM public.vinculo v JOIN public.empresa e ON e.id = v.empresa_id
		WHERE v.usuario_id = privado.eu() AND v.ate IS NULL AND v.papel IN ('despachante', 'responsavel') AND e.suspensa_em IS NULL $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION privado.empresas_que_despacho() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privado.empresas_que_despacho() TO app_web;--> statement-breakpoint
CREATE POLICY "servico_ver" ON "servico" AS PERMISSIVE FOR SELECT TO "app_web" USING ("servico"."empresa_id" = any ((select privado.empresas_que_despacho())::uuid[]));--> statement-breakpoint
CREATE POLICY "servico_resolver" ON "servico" AS PERMISSIVE FOR UPDATE TO "app_web" USING ("servico"."empresa_id" = any ((select privado.empresas_que_despacho())::uuid[])) WITH CHECK ("servico"."empresa_id" = any ((select privado.empresas_que_despacho())::uuid[]));--> statement-breakpoint
-- ADR-014: o que já foi enviado antes desta migração também vira serviço (1ª tentativa, com o mesmo id da parada).
INSERT INTO servico (id, empresa_id, criado_em) SELECT p.id, l.empresa_id, p.criada_em FROM parada p JOIN linha l ON l.id = p.linha_id WHERE l.enviada_em IS NOT NULL;--> statement-breakpoint
UPDATE parada p SET servico_id = p.id FROM linha l WHERE l.id = p.linha_id AND l.enviada_em IS NOT NULL;--> statement-breakpoint
-- Quem despacha só resolve e dá baixa. Criar é com os gatilhos; apagar, com a limpeza.
GRANT SELECT, UPDATE (destino, baixa_em) ON servico TO app_web;--> statement-breakpoint
-- Enviou a linha: cada parada nova vira um serviço da empresa. A que veio de uma pendência já tem o seu.
CREATE FUNCTION privado.abre_servicos() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
BEGIN
	INSERT INTO public.servico (id, empresa_id)
		SELECT p.id, NEW.empresa_id FROM public.parada p WHERE p.linha_id = NEW.id AND p.servico_id IS NULL
		ON CONFLICT DO NOTHING; -- enviada, trazida de volta e enviada de novo
	UPDATE public.parada SET servico_id = id WHERE linha_id = NEW.id AND servico_id IS NULL;
	RETURN NULL;
END
$$;--> statement-breakpoint
-- Parada entrando em uma linha: confere de qual serviço é e conta a tentativa. O número que vier do app não vale.
CREATE FUNCTION privado.liga_servico() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
DECLARE
	v_empresa uuid;
	v_enviada timestamptz;
	v_ultima record;
BEGIN
	NEW.tentativa := 1;
	SELECT l.empresa_id, l.enviada_em INTO v_empresa, v_enviada FROM public.linha l WHERE l.id = NEW.linha_id;
	IF v_empresa IS NULL THEN
		NEW.servico_id := NULL; -- linha própria do motorista
		RETURN NEW;
	END IF;
	IF NEW.servico_id IS NULL THEN
		-- Toque repetido: a parada já existe e o ON CONFLICT do app vai ignorar esta.
		IF v_enviada IS NULL OR EXISTS (SELECT 1 FROM public.parada p WHERE p.id = NEW.id) THEN
			RETURN NEW;
		END IF;
		INSERT INTO public.servico (id, empresa_id) VALUES (NEW.id, v_empresa) ON CONFLICT DO NOTHING;
		NEW.servico_id := NEW.id;
	END IF;
	PERFORM 1 FROM public.servico s WHERE s.id = NEW.servico_id AND s.empresa_id = v_empresa FOR UPDATE;
	IF NOT FOUND THEN
		RAISE EXCEPTION 'servico_da_empresa' USING ERRCODE = '42501';
	END IF;
	SELECT p.tentativa, p.status, l.enviada_em INTO v_ultima
		FROM public.parada p JOIN public.linha l ON l.id = p.linha_id
		WHERE p.servico_id = NEW.servico_id ORDER BY p.tentativa DESC LIMIT 1;
	IF FOUND THEN
		-- Já foi feita, ou já está em outra linha que ainda nem saiu.
		IF v_ultima.status = 'feita' OR v_ultima.enviada_em IS NULL THEN
			RAISE EXCEPTION 'servico_da_empresa' USING ERRCODE = '42501';
		END IF;
		NEW.tentativa := v_ultima.tentativa + 1;
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
-- Depois de ligada, a parada não troca de serviço. A única mudança que passa é a de abre_servicos.
CREATE FUNCTION privado.guarda_servico_da_parada() RETURNS trigger
	LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
	AS $$
BEGIN
	IF privado.eu() IS NOT NULL AND NOT (
		OLD.servico_id IS NULL AND NEW.servico_id = OLD.id AND NEW.tentativa = OLD.tentativa AND EXISTS (
			SELECT 1 FROM public.servico s JOIN public.linha l ON l.empresa_id = s.empresa_id WHERE s.id = NEW.servico_id AND l.id = NEW.linha_id)
	) THEN
		RAISE EXCEPTION 'servico_da_empresa' USING ERRCODE = '42501';
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE FUNCTION privado.assina_servico() RETURNS trigger
	LANGUAGE plpgsql SET search_path = ''
	AS $$
BEGIN
	IF NEW.destino IS DISTINCT FROM OLD.destino THEN
		NEW.destino_em := CASE WHEN NEW.destino IS NULL THEN NULL ELSE now() END;
		NEW.destino_por := CASE WHEN NEW.destino IS NULL THEN NULL ELSE privado.eu() END;
	END IF;
	IF (NEW.baixa_em IS NULL) <> (OLD.baixa_em IS NULL) THEN
		NEW.baixa_em := CASE WHEN NEW.baixa_em IS NULL THEN NULL ELSE now() END;
		NEW.baixa_por := CASE WHEN NEW.baixa_em IS NULL THEN NULL ELSE privado.eu() END;
	ELSE
		NEW.baixa_em := OLD.baixa_em;
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER linha_abre_servicos AFTER UPDATE OF enviada_em ON linha
	FOR EACH ROW WHEN (OLD.enviada_em IS NULL AND NEW.enviada_em IS NOT NULL)
	EXECUTE FUNCTION privado.abre_servicos();--> statement-breakpoint
CREATE TRIGGER parada_servico BEFORE INSERT ON parada
	FOR EACH ROW EXECUTE FUNCTION privado.liga_servico();--> statement-breakpoint
CREATE TRIGGER parada_mesmo_servico BEFORE UPDATE ON parada
	FOR EACH ROW WHEN ((NEW.servico_id, NEW.tentativa) IS DISTINCT FROM (OLD.servico_id, OLD.tentativa))
	EXECUTE FUNCTION privado.guarda_servico_da_parada();--> statement-breakpoint
CREATE TRIGGER servico_assina BEFORE UPDATE OF destino, baixa_em ON servico
	FOR EACH ROW WHEN (privado.eu() IS NOT NULL)
	EXECUTE FUNCTION privado.assina_servico();--> statement-breakpoint
-- Tudo o que ainda precisa de alguém: o que está na base e o que ficou sem destino em dias anteriores. Confere o
-- papel uma vez e devolve só os ids: os dados da parada são lidos depois, pelas políticas de sempre.
CREATE FUNCTION privado.pendencias(p_empresa uuid, p_hoje date) RETURNS TABLE (parada_id uuid, data date, na_base boolean)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT p.id, l.data, s.destino IS NOT NULL
		FROM public.parada p JOIN public.servico s ON s.id = p.servico_id JOIN public.linha l ON l.id = p.linha_id
		WHERE (SELECT privado.tenho_papel(p_empresa, '{despachante,responsavel}'))
			AND s.empresa_id = p_empresa AND p.status <> 'feita' AND l.enviada_em IS NOT NULL
			AND (s.destino = 'base' OR (s.destino IS NULL AND l.data < p_hoje))
			AND NOT EXISTS (SELECT 1 FROM public.parada o WHERE o.servico_id = p.servico_id AND o.tentativa > p.tentativa)
		ORDER BY s.destino_em, l.data, p.ordem, p.id $$;--> statement-breakpoint
-- Nome de quem é ou já foi da empresa, para contar quem fez cada tentativa. Só para quem cuida das linhas dela.
CREATE FUNCTION privado.nome_na_empresa(p_empresa uuid, p_usuario text) RETURNS text
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
	AS $$ SELECT u.nome FROM public.usuario u
		WHERE u.id = p_usuario AND privado.tenho_papel(p_empresa, '{despachante,responsavel}')
			AND EXISTS (SELECT 1 FROM public.vinculo v WHERE v.empresa_id = p_empresa AND v.usuario_id = p_usuario) $$;--> statement-breakpoint
-- Guarda de 90 dias: apaga de vez a linha da empresa com paradas (cliente, endereço) e eventos. A linha
-- própria do motorista não entra aqui. Ninguém chama pela tela: só o servidor, uma vez por dia e no login.
CREATE FUNCTION privado.limpar_dados_da_empresa() RETURNS integer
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
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION privado.abre_servicos(), privado.liga_servico(), privado.guarda_servico_da_parada(), privado.assina_servico(), privado.pendencias(uuid, date), privado.nome_na_empresa(uuid, text), privado.limpar_dados_da_empresa() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privado.pendencias(uuid, date), privado.nome_na_empresa(uuid, text) TO app_web;
