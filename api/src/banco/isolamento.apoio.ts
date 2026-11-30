// Apoio dos testes de integração do isolamento (T19). Não entra no build (tsconfig.build.json).
// Exige o banco preparado: npm run banco:preparar.
import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { comEmpresa } from './com-empresa.js';
import { aplicarIsolamentoPorEmpresa } from './isolamento.js';
import type { Tabelas } from './tabelas.js';

export const URL_APP = process.env.DATABASE_URL_APP as string;
export const URL_DONO = process.env.DATABASE_URL_DONO as string;

/** Tabela só de teste, no molde de uma tabela de empresa. Não é tabela do produto. */
export const TABELA_DE_TESTE = 't19_teste_item';

export interface Item {
  empresa_id: string;
  texto: string;
}

export interface Empresas {
  x: string;
  y: string;
}

/** Itens semeados: o mesmo texto existe nas duas empresas, como o mesmo CPF existiria. */
export const ITENS = {
  x: ['x-1', 'x-2', 'mesmo-valor'],
  y: ['y-1', 'y-2', 'y-3', 'mesmo-valor'],
} as const;

export async function criarCenario(dono: Kysely<Tabelas>, app: Kysely<Tabelas>): Promise<Empresas> {
  const sufixo = randomUUID().slice(0, 8);
  const empresas = await dono
    .insertInto('empresa')
    .values([
      { subdominio: `t19-x-${sufixo}`, nome: 'Empresa X (teste)' },
      { subdominio: `t19-y-${sufixo}`, nome: 'Empresa Y (teste)' },
    ])
    .returning(['id', 'subdominio'])
    .execute();
  const x = empresas.find((e) => e.subdominio.startsWith('t19-x-'))!.id;
  const y = empresas.find((e) => e.subdominio.startsWith('t19-y-'))!.id;

  await sql`drop table if exists ${sql.table(TABELA_DE_TESTE)}`.execute(dono);
  await sql`
    create table ${sql.table(TABELA_DE_TESTE)} (
      empresa_id uuid not null references empresa (id),
      id uuid not null default gen_random_uuid(),
      texto text not null,
      primary key (empresa_id, id)
    )`.execute(dono);
  await aplicarIsolamentoPorEmpresa(dono as Kysely<unknown>, TABELA_DE_TESTE);
  await sql`grant select, insert, update, delete on ${sql.table(TABELA_DE_TESTE)} to app`.execute(dono);

  // Semeia pelo próprio caminho da aplicação: o empresa_id vem da transação, não do código.
  for (const [empresa, textos] of [
    [x, ITENS.x],
    [y, ITENS.y],
  ] as const) {
    await comEmpresa(app, empresa, async (trx) => {
      for (const texto of textos) {
        await sql`insert into ${sql.table(TABELA_DE_TESTE)} (empresa_id, texto)
          values (nullif(current_setting('app.empresa_id', true), '')::uuid, ${texto})`.execute(trx);
      }
    });
  }
  return { x, y };
}

/** Qualquer coisa que execute SQL: o pool, a transação completa ou o Trx restrito. */
export type Executor = Pick<Kysely<unknown>, 'getExecutor'>;

export async function lerItens(db: Executor): Promise<Item[]> {
  const { rows } = await sql<Item>`select empresa_id, texto from ${sql.table(TABELA_DE_TESTE)} order by texto`.execute(db);
  return rows;
}

export async function desfazerCenario(dono: Kysely<Tabelas>, empresas: Empresas | undefined): Promise<void> {
  await sql`drop table if exists ${sql.table(TABELA_DE_TESTE)}`.execute(dono);
  if (!empresas) return;
  const ids = [empresas.x, empresas.y];
  await dono.deleteFrom('tarefa').where('empresa_id', 'in', ids).execute();
  await dono.deleteFrom('empresa').where('id', 'in', ids).execute();
}
