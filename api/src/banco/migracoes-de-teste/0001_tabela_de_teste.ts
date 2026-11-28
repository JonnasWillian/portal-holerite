// Migração usada só pelo teste de integração do migrador. Não é uma tabela do produto.
import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`create table t1_teste_migracao (id integer primary key)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table t1_teste_migracao`.execute(db);
}
