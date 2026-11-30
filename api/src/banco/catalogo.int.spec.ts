// T19, critérios 4 e 5: papéis e catálogo do banco.
import { type Kysely, sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { conferirCatalogo, type ProblemaDeCatalogo } from './catalogo.js';
import { criarKysely } from './conexao.js';
import { aplicarIsolamentoPorEmpresa } from './isolamento.js';
import { URL_DONO } from './isolamento.apoio.js';

const dono = criarKysely(URL_DONO, 1);

/** Roda DDL de teste numa transação que sempre é desfeita: nada fica no banco. */
async function semDeixarRastro(ddl: (trx: Kysely<unknown>) => Promise<void>): Promise<ProblemaDeCatalogo[]> {
  const trx = await dono.startTransaction().execute();
  try {
    await ddl(trx as unknown as Kysely<unknown>);
    return await conferirCatalogo(trx as unknown as Kysely<unknown>);
  } finally {
    await trx.rollback().execute();
  }
}

async function criarTabelaCerta(db: Kysely<unknown>, nome: string, extra = ''): Promise<void> {
  await sql`create table ${sql.table(nome)} (
    empresa_id uuid not null references empresa (id),
    id uuid not null default gen_random_uuid(),
    ${sql.raw(extra)}
    primary key (empresa_id, id))`.execute(db);
  await aplicarIsolamentoPorEmpresa(db, nome);
}

describe('papéis e catálogo do banco (PostgreSQL real)', () => {
  afterAll(() => dono.destroy());

  it('(4) o papel app não é dono de nada e não tem BYPASSRLS nem superusuário', async () => {
    const { rows } = await sql<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean; objetos: number }>`
      select r.rolname, r.rolsuper, r.rolbypassrls,
        (select count(*)::int from pg_class c where c.relowner = r.oid)
        + (select count(*)::int from pg_proc p where p.proowner = r.oid)
        + (select count(*)::int from pg_namespace n where n.nspowner = r.oid) as objetos
      from pg_roles r where r.rolname in ('app', 'admin_plataforma') order by r.rolname`.execute(dono);
    expect(rows).toEqual([
      { rolname: 'admin_plataforma', rolsuper: false, rolbypassrls: false, objetos: 0 },
      { rolname: 'app', rolsuper: false, rolbypassrls: false, objetos: 0 },
    ]);
  });

  it('tarefa guarda só ids: a lista de colunas é fixa (coluna nova exige revisão do Tech Lead)', async () => {
    const { rows } = await sql<{ coluna: string; tipo: string }>`
      select column_name as coluna, data_type as tipo
      from information_schema.columns
      where table_schema = 'public' and table_name = 'tarefa'
      order by ordinal_position`.execute(dono);
    expect(rows).toEqual([
      { coluna: 'id', tipo: 'uuid' },
      { coluna: 'empresa_id', tipo: 'uuid' },
      { coluna: 'tipo', tipo: 'text' },
      { coluna: 'referencia_id', tipo: 'uuid' },
      { coluna: 'situacao', tipo: 'text' },
      { coluna: 'tentativas', tipo: 'integer' },
      { coluna: 'disponivel_em', tipo: 'timestamp with time zone' },
      { coluna: 'criada_em', tipo: 'timestamp with time zone' },
      { coluna: 'concluida_em', tipo: 'timestamp with time zone' },
    ]);
  });

  it('(5) o catálogo real está conforme: toda tabela fora da lista fechada segue a regra', async () => {
    expect(await conferirCatalogo(dono as unknown as Kysely<unknown>)).toEqual([]);
  });

  it('(5) uma tabela de empresa criada com a política padrão e FK composta passa', async () => {
    const problemas = await semDeixarRastro(async (db) => {
      await criarTabelaCerta(db, 't19_pai');
      await criarTabelaCerta(db, 't19_filho', 'pai_id uuid not null,');
      await sql`alter table t19_filho add foreign key (empresa_id, pai_id) references t19_pai (empresa_id, id)`.execute(db);
    });
    expect(problemas).toEqual([]);
  });

  it('T5: as tabelas de auditoria são só de inclusão para app e admin_plataforma', async () => {
    const problemas = await semDeixarRastro(async (db) => {
      await sql`grant update on registro_acesso to app`.execute(db);
      await sql`grant delete on auditoria_administrador to admin_plataforma`.execute(db);
      // UPDATE concedido numa coluna só também altera o registro.
      await sql`grant update (resultado) on auditoria_administrador to app`.execute(db);
    });
    expect(problemas.map((p) => `${p.objeto}: ${p.problema}`)).toEqual([
      'public.auditoria_administrador: admin_plataforma pode alterar ou apagar em tabela só de inclusão',
      'public.auditoria_administrador: app pode alterar ou apagar em tabela só de inclusão',
      'public.registro_acesso: app pode alterar ou apagar em tabela só de inclusão',
    ]);

    const semTabela = await semDeixarRastro(async (db) => {
      await sql`drop table auditoria_administrador`.execute(db);
    });
    expect(semTabela).toEqual([{ objeto: 'public.auditoria_administrador', problema: 'tabela só de inclusão não existe' }]);
  });

  it('(5) o catálogo reprova cada esquecimento', async () => {
    const problemas = await semDeixarRastro(async (db) => {
      await sql`create table t19_sem_empresa (id uuid primary key)`.execute(db);
      await sql`create table t19_empresa_nula (empresa_id uuid references empresa (id))`.execute(db);
      await aplicarIsolamentoPorEmpresa(db, 't19_empresa_nula');
      await sql`create table t19_sem_rls (empresa_id uuid not null references empresa (id))`.execute(db);
      await criarTabelaCerta(db, 't19_sem_forcar');
      await sql`alter table t19_sem_forcar no force row level security`.execute(db);
      await criarTabelaCerta(db, 't19_sem_politica');
      await sql`drop policy isolamento_por_empresa on t19_sem_politica`.execute(db);
      await criarTabelaCerta(db, 't19_politica_aberta');
      await sql`create policy aberta on t19_politica_aberta for select using (true)`.execute(db);
      await sql`create table t19_alvo (id uuid primary key)`.execute(db);
      await criarTabelaCerta(db, 't19_fk_sem_empresa', 'alvo_id uuid references t19_alvo (id),');
      await criarTabelaCerta(db, 't19_admin_le');
      await sql`grant select on t19_admin_le to admin_plataforma`.execute(db);
      await criarTabelaCerta(db, 't19_admin_coluna', 'segredo text,');
      await sql`grant select (segredo) on t19_admin_coluna to admin_plataforma`.execute(db);
      // Com o vínculo, admin_plataforma poderia fazer SET ROLE app e ler tudo o que o app lê.
      await sql`grant app to admin_plataforma`.execute(db);
      await sql`create view t19_view as select * from empresa`.execute(db);
      await sql`create function t19_definer() returns int language sql security definer as 'select 1'`.execute(db);
      await sql`create table t19_do_app (id int)`.execute(db);
      // Para transferir a posse, o dono precisa poder assumir o papel app, e o app precisa de
      // CREATE no schema. Tudo isso é desfeito no rollback.
      await sql`grant app to current_user`.execute(db);
      await sql`grant create on schema public to app`.execute(db);
      await sql`alter table t19_do_app owner to app`.execute(db);
      // DEF-001: o mesmo esquecimento fora do public, com acesso dado ao app.
      await sql`create schema t19_outro`.execute(db);
      await sql`create table t19_outro.vaza (empresa_id uuid, cpf text)`.execute(db);
      await sql`grant usage on schema t19_outro to app`.execute(db);
      await sql`grant select on t19_outro.vaza to app`.execute(db);
      // A lista fechada vale por schema: uma "empresa" fora do public não fica de fora da regra.
      await sql`create table t19_outro.empresa (id uuid primary key)`.execute(db);
      await sql`create view t19_outro.v as select * from t19_outro.vaza`.execute(db);
      await sql`create function t19_outro.definer() returns int language sql security definer as 'select 1'`.execute(db);
    });

    const achados = problemas.map((p) => `${p.objeto}: ${p.problema}`);
    expect(achados).toEqual(
      expect.arrayContaining([
        'public.t19_sem_empresa: sem coluna empresa_id uuid',
        'public.t19_empresa_nula: empresa_id aceita nulo',
        'public.t19_sem_rls: RLS desativado',
        'public.t19_sem_rls: RLS não forçado',
        'public.t19_sem_rls: sem a política padrão (USING e WITH CHECK pela empresa da transação)',
        'public.t19_sem_forcar: RLS não forçado',
        'public.t19_sem_politica: sem a política padrão (USING e WITH CHECK pela empresa da transação)',
        'public.t19_politica_aberta: política permissiva diferente da padrão',
        'public.t19_fk_sem_empresa: chave estrangeira sem empresa_id: t19_fk_sem_empresa_alvo_id_fkey',
        'public.t19_admin_le: admin_plataforma tem permissão em tabela de empresa',
        'public.t19_admin_coluna: admin_plataforma tem permissão em tabela de empresa',
        'admin_plataforma: é membro do papel app',
        'public.t19_view: view sem security_invoker',
        'public.t19_definer: função SECURITY DEFINER fora da lista revisada',
        'public.t19_do_app: pertence ao papel app',
        't19_outro.vaza: empresa_id aceita nulo',
        't19_outro.vaza: RLS desativado',
        't19_outro.vaza: RLS não forçado',
        't19_outro.vaza: sem a política padrão (USING e WITH CHECK pela empresa da transação)',
        't19_outro.empresa: sem coluna empresa_id uuid',
        't19_outro.v: view sem security_invoker',
        't19_outro.definer: função SECURITY DEFINER fora da lista revisada',
      ]),
    );
    // A tabela-alvo da FK também não segue a regra; nenhuma tabela certa aparece.
    expect(achados.filter((a) => a.startsWith('public.t19_alvo:')).length).toBeGreaterThan(0);
    expect(new Set(problemas.map((p) => p.objeto)).has('public.empresa')).toBe(false);
  });

  it('(5) DEF-001: tabela, view e função SECURITY DEFINER fora do public não escapam da conferência', async () => {
    const problemas = await semDeixarRastro(async (db) => {
      await sql`create schema t19_def001`.execute(db);
      await sql`create table t19_def001.vaza (empresa_id uuid, cpf text)`.execute(db);
      await sql`grant usage on schema t19_def001 to app`.execute(db);
      await sql`grant select on t19_def001.vaza to app`.execute(db);
      await sql`create view t19_def001.v_vaza as select * from t19_def001.vaza`.execute(db);
      await sql`create function t19_def001.definer_vaza() returns int language sql security definer as 'select 1'`.execute(db);
    });

    // Filtra pelo nome sem o schema: o que se prova é que os objetos aparecem, não o formato do nome.
    const nomes = new Set(['vaza', 'v_vaza', 'definer_vaza']);
    const achados = problemas
      .filter((p) => nomes.has(p.objeto.split('.').at(-1) as string))
      .map((p) => `${p.objeto}: ${p.problema}`)
      .sort();
    expect(achados).toEqual(
      [
        't19_def001.vaza: empresa_id aceita nulo',
        't19_def001.vaza: RLS desativado',
        't19_def001.vaza: RLS não forçado',
        't19_def001.vaza: sem a política padrão (USING e WITH CHECK pela empresa da transação)',
        't19_def001.v_vaza: view sem security_invoker',
        't19_def001.definer_vaza: função SECURITY DEFINER fora da lista revisada',
      ].sort(),
    );
  });
});
