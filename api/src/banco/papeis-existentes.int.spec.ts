// DEF-002: papéis são do cluster. Um banco novo no mesmo cluster (banco recriado, segundo banco)
// encontra app e admin_plataforma já criados e precisa receber as migrações do mesmo jeito.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { conferirCatalogo } from './catalogo.js';
import { criarKysely } from './conexao.js';
import { migrar } from './migrador.js';

const URL_SUPERUSUARIO = process.env.DATABASE_URL_SUPERUSUARIO as string;
const URL_DONO = process.env.DATABASE_URL_DONO as string;
const BANCO_NOVO = 'portal_holerite_def002';
// As migrações compiladas, as mesmas que o banco:preparar aplica (ele roda o build antes dos testes).
const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'banco', 'migracoes');

function comBanco(url: string, banco: string): string {
  const u = new URL(url);
  u.pathname = `/${banco}`;
  return u.toString();
}

const urlDonoNovo = comBanco(URL_DONO, BANCO_NOVO);
// O banco do superusuário de manutenção, para criar e apagar o banco novo sem estar conectado nele.
const superusuario = criarKysely(comBanco(URL_SUPERUSUARIO, 'postgres'), 1);

interface Papel {
  rolname: string;
  rolsuper: boolean;
  rolinherit: boolean;
  rolcreaterole: boolean;
  rolcreatedb: boolean;
  rolcanlogin: boolean;
  rolreplication: boolean;
  rolbypassrls: boolean;
  rolconnlimit: number;
}

/** Atributos de app e admin_plataforma como a migração 0001 os cria do zero. */
const COMO_NASCEM = {
  rolsuper: false,
  rolinherit: false,
  rolcreaterole: false,
  rolcreatedb: false,
  rolcanlogin: true,
  rolreplication: false,
  rolbypassrls: false,
  rolconnlimit: -1,
};

async function papeis(): Promise<Papel[]> {
  const { rows } = await sql<Papel>`
    select rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls, rolconnlimit
    from pg_roles where rolname in ('app', 'admin_plataforma') order by rolname`.execute(superusuario);
  return rows;
}

async function nomesDasMigracoes(): Promise<string[]> {
  const arquivos = await fs.readdir(PASTA);
  return arquivos.filter((a) => /^\d{4}_.+\.js$/.test(a)).map((a) => a.replace(/\.js$/, '')).sort();
}

async function recriarBancoNovo(): Promise<void> {
  await sql`drop database if exists ${sql.id(BANCO_NOVO)} with (force)`.execute(superusuario);
  // O dono do banco é dono do schema public, como no banco:preparar.
  await sql`create database ${sql.id(BANCO_NOVO)} owner dono`.execute(superusuario);
}

describe('DEF-002: migrações num banco novo do mesmo cluster, com os papéis já criados (PostgreSQL real)', () => {
  beforeAll(async () => {
    expect(URL_SUPERUSUARIO, 'DATABASE_URL_SUPERUSUARIO').toBeTruthy();
    expect(URL_DONO, 'DATABASE_URL_DONO').toBeTruthy();
    expect(await nomesDasMigracoes(), 'rode npm run banco:preparar antes (gera dist/banco/migracoes)').not.toEqual([]);
  });

  beforeEach(async () => {
    // O banco principal dos testes já rodou a 0001: os papéis existem no cluster.
    expect((await papeis()).map((p) => p.rolname)).toEqual(['admin_plataforma', 'app']);
    await recriarBancoNovo();
  });

  afterAll(async () => {
    await sql`drop database if exists ${sql.id(BANCO_NOVO)} with (force)`.execute(superusuario);
    await superusuario.destroy();
  });

  it('aplica todas as migrações e os papéis seguem como nascem do zero, com o catálogo conforme', async () => {
    const resultado = await migrar(urlDonoNovo, 'latest', { pasta: PASTA });

    expect(resultado).toEqual({
      comando: 'latest',
      aplicadas: (await nomesDasMigracoes()).map((nome) => ({ nome, direcao: 'Up' })),
    });
    expect(await papeis()).toEqual([
      { rolname: 'admin_plataforma', ...COMO_NASCEM },
      { rolname: 'app', ...COMO_NASCEM },
    ]);
    const db = criarKysely(urlDonoNovo, 1);
    try {
      expect(await conferirCatalogo(db as unknown as Kysely<unknown>)).toEqual([]);
    } finally {
      await db.destroy();
    }
  });

  it('papel existente com atributo que o dono pode corrigir termina como nasceria do zero', async () => {
    await sql`alter role app inherit connection limit 3`.execute(superusuario);
    try {
      await migrar(urlDonoNovo, 'latest', { pasta: PASTA });
      expect((await papeis()).find((p) => p.rolname === 'app')).toEqual({ rolname: 'app', ...COMO_NASCEM });
    } finally {
      await sql`alter role app noinherit connection limit -1`.execute(superusuario);
    }
  });

  it('papel existente com mais acesso do que o dono pode tirar faz a migração falhar sem deixar nada', async () => {
    await sql`alter role admin_plataforma bypassrls`.execute(superusuario);
    try {
      const falha = await migrar(urlDonoNovo, 'latest', { pasta: PASTA }).then(
        () => null,
        (e: unknown) => e as Error & { cause?: Error },
      );
      expect(falha?.message).toBe('Migração falhou em 0001_base_multitenant');
      expect(falha?.cause?.message).toContain('O papel admin_plataforma já existe com acesso ou configuração além');
      expect(falha?.cause?.message).toContain('BYPASSRLS');

      // A transação da migração foi desfeita: nenhuma tabela no banco novo e o papel intacto.
      const db = criarKysely(urlDonoNovo, 1);
      try {
        const { rows } = await sql<{ existe: boolean }>`select to_regclass('public.empresa') is not null as existe`.execute(db);
        expect(rows[0].existe).toBe(false);
      } finally {
        await db.destroy();
      }
      expect((await papeis()).find((p) => p.rolname === 'admin_plataforma')?.rolbypassrls).toBe(true);
    } finally {
      await sql`alter role admin_plataforma nobypassrls`.execute(superusuario);
    }
  });
});
