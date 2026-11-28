import { Logger } from '@nestjs/common';
import { sql } from 'kysely';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { criarKysely } from './conexao.js';

const url = process.env.DATABASE_URL_DONO as string;

async function pidDoBackend(db: ReturnType<typeof criarKysely>): Promise<number> {
  const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(db);
  return rows[0].pid;
}

describe('pool da aplicação (PostgreSQL real)', () => {
  const db = criarKysely(url, 1);
  const administrador = criarKysely(url, 1);

  afterAll(async () => {
    await db.destroy();
    await administrador.destroy();
  });

  it('conexão parada derrubada pelo servidor não derruba o processo, e a próxima consulta funciona', async () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const pidAntes = await pidDoBackend(db);

    await sql`select pg_terminate_backend(${pidAntes})`.execute(administrador);
    await vi.waitFor(() => expect(log).toHaveBeenCalled(), { timeout: 5000 });
    expect(String(log.mock.calls[0][0])).toContain('57P01');

    const pidDepois = await pidDoBackend(db);
    expect(pidDepois).not.toBe(pidAntes);
  });
});
