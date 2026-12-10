-- Desfaz 0001. De propósito NÃO devolve privilégios aos papéis públicos
-- (anon/authenticated): reabrir acesso é mudança de segurança e precisa de
-- decisão explícita. Só remove o registro da migração.
DELETE FROM drizzle.__drizzle_migrations
WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
