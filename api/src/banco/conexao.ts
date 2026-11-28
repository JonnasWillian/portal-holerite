// Uso interno do módulo banco. O lint proíbe importar este arquivo (e o pacote pg) fora de src/banco.
import { Logger } from '@nestjs/common';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

/** Tabelas tipadas entram com as migrações (T19 em diante). */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Tabelas {}

export function criarKysely(connectionString: string, max = 10): Kysely<Tabelas> {
  const pool = new pg.Pool({ connectionString, max });
  tratarErrosDoPool(pool);
  return new Kysely<Tabelas>({ dialect: new PostgresDialect({ pool }) });
}

const logger = new Logger('Banco');

/**
 * Uma conexão parada que cai (reinício ou manutenção do PostgreSQL) faz o pool emitir `error`.
 * Sem quem trate, o evento derruba o processo. O pool já descarta a conexão; aqui só registramos,
 * sem a mensagem do erro, que pode trazer endereço ou usuário do banco.
 */
export function tratarErrosDoPool(pool: pg.Pool): void {
  pool.on('error', (erro: Error & { code?: string }) => {
    logger.error(`Conexão parada do pool falhou e foi descartada (${erro.code ?? erro.name})`);
  });
}
