// Uso interno do módulo banco. O lint proíbe importar este arquivo (e o pacote pg) fora de src/banco.
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Tabelas } from './tabelas.js';

export type { Tabelas };

export function criarKysely(connectionString: string, max = 10): Kysely<Tabelas> {
  const pool = new pg.Pool({ connectionString, max });
  return new Kysely<Tabelas>({ dialect: new PostgresDialect({ pool }) });
}
