Acesso ao banco de dados.

- Dado de motorista: sempre `comoUsuario(usuarioId, (db) => ...)`, de `como-usuario.ts` (ADR-010). `getDb()` é só para o login.
- Não chame mapa nem IA dentro da transação.
- Tabela nova: RLS, política e GRANT na migração, e a classificação em `trava.test.ts`.
