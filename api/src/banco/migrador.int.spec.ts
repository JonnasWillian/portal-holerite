import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarKysely } from './conexao.js';
import { migrar } from './migrador.js';

const url = process.env.DATABASE_URL_DONO as string;
const opcoes = {
  pasta: path.join(path.dirname(fileURLToPath(import.meta.url)), 'migracoes-de-teste'),
  tabela: 't1_teste_kysely_migration',
  tabelaDeTrava: 't1_teste_kysely_migration_lock',
};
const db = criarKysely(url, 1);

async function existeTabela(): Promise<boolean> {
  const { rows } = await sql<{ existe: boolean }>`
    select to_regclass('public.t1_teste_migracao') is not null as existe`.execute(db);
  return rows[0].existe;
}

describe('migrador (PostgreSQL real)', () => {
  beforeAll(async () => {
    expect(url, 'DATABASE_URL_DONO').toBeTruthy();
    await migrar(url, 'reset', opcoes);
  });

  afterAll(async () => {
    await migrar(url, 'reset', opcoes);
    await sql`drop table if exists t1_teste_kysely_migration, t1_teste_kysely_migration_lock`.execute(db);
    await db.destroy();
  });

  it('faz up e down da migração', async () => {
    expect(await existeTabela()).toBe(false);

    expect(await migrar(url, 'up', opcoes)).toEqual({
      comando: 'up',
      aplicadas: [{ nome: '0001_tabela_de_teste', direcao: 'Up' }],
    });
    expect(await existeTabela()).toBe(true);

    const status = await migrar(url, 'status', opcoes);
    expect(status.comando === 'status' && status.migracoes[0].aplicadaEm).toBeInstanceOf(Date);

    expect(await migrar(url, 'down', opcoes)).toEqual({
      comando: 'down',
      aplicadas: [{ nome: '0001_tabela_de_teste', direcao: 'Down' }],
    });
    expect(await existeTabela()).toBe(false);
  });

  it('down sem nada aplicado não faz nada', async () => {
    expect(await migrar(url, 'down', opcoes)).toEqual({ comando: 'down', aplicadas: [] });
  });

  it('pasta de migrações inexistente equivale a nenhuma migração', async () => {
    const semPasta = { ...opcoes, pasta: path.join(opcoes.pasta, 'nao-existe') };
    expect(await migrar(url, 'status', semPasta)).toEqual({ comando: 'status', migracoes: [] });
  });
});
