// Uso interno do módulo banco. O lint proíbe importar este arquivo (e o pacote pg) fora de src/banco.
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

/** Tabelas tipadas entram com as migrações (T19 em diante). */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Tabelas {}

export function criarKysely(connectionString: string, max = 10): Kysely<Tabelas> {
  const pool = new pg.Pool({ connectionString, max });
  return new Kysely<Tabelas>({ dialect: new PostgresDialect({ pool }) });
}
