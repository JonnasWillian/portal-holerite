import { type Kysely, sql } from 'kysely';

/**
 * Lista fechada de tabelas fora do RLS (plano técnico, 1.1), qualificadas por schema. Toda tabela
 * nova fora desta lista precisa da política padrão; acrescentar um nome aqui exige revisão do
 * Tech Lead.
 */
export const TABELAS_DA_PLATAFORMA: readonly string[] = [
  'public.empresa',
  'public.tarefa',
  // T5: comandos do administrador (ADR-007). Só o admin_plataforma lê e inclui; o app não a vê.
  'public.auditoria_administrador',
  'public.kysely_migration',
  'public.kysely_migration_lock',
];

/**
 * Tabelas só de inclusão (CA10): nem app nem admin_plataforma podem ter UPDATE, DELETE ou
 * TRUNCATE nelas, nem por coluna. Só o dono, que roda as migrações, pode.
 */
export const TABELAS_SO_DE_INCLUSAO: readonly string[] = ['public.registro_acesso', 'public.auditoria_administrador'];

/** Funções SECURITY DEFINER revisadas pelo Tech Lead, qualificadas por schema (ainda nenhuma). */
export const FUNCOES_SECURITY_DEFINER_REVISADAS: readonly string[] = [];

/**
 * A conferência vale para todo schema que não é do sistema (DEF-001): uma migração pode criar
 * tabela, view ou função fora do public. "^pg_" cobre pg_catalog, pg_toast e os temporários.
 */
const SCHEMA_DE_USUARIO = sql.raw("(n.nspname <> 'information_schema' and n.nspname !~ '^pg_')");

export const PAPEIS_SEM_BYPASS: readonly string[] = ['app', 'admin_plataforma'];

/** Texto que o PostgreSQL devolve (pg_get_expr) para a expressão da política padrão. */
export const EXPRESSAO_DA_POLITICA =
  "(empresa_id = (NULLIF(current_setting('app.empresa_id'::text, true), ''::text))::uuid)";

export interface ProblemaDeCatalogo {
  objeto: string;
  problema: string;
}

interface LinhaDeTabela {
  tabela: string;
  rls: boolean;
  forcado: boolean;
  empresa_tipo: string | null;
  empresa_not_null: boolean | null;
  politicas: { permissiva: boolean; cmd: string; using: string | null; check: string | null }[];
  fks_sem_empresa: string[];
  admin_tem_acesso: boolean;
}

/**
 * Confere no catálogo as regras do isolamento entre empresas (plano técnico, seção 3, camada 1).
 * Devolve a lista de problemas; vazia quando está tudo certo. Só lê o catálogo.
 */
export async function conferirCatalogo(db: Kysely<unknown>): Promise<ProblemaDeCatalogo[]> {
  const problemas: ProblemaDeCatalogo[] = [];
  const add = (objeto: string, problema: string) => problemas.push({ objeto, problema });

  const tabelas = await sql<LinhaDeTabela>`
    select n.nspname || '.' || c.relname as tabela, c.relrowsecurity as rls, c.relforcerowsecurity as forcado,
      format_type(a.atttypid, a.atttypmod) as empresa_tipo, a.attnotnull as empresa_not_null,
      (select coalesce(json_agg(json_build_object(
          'permissiva', p.polpermissive, 'cmd', p.polcmd,
          'using', pg_get_expr(p.polqual, p.polrelid), 'check', pg_get_expr(p.polwithcheck, p.polrelid))), '[]')
        from pg_policy p where p.polrelid = c.oid) as politicas,
      (select coalesce(json_agg(k.conname order by k.conname), '[]')
        from pg_constraint k
        where k.conrelid = c.oid and k.contype = 'f' and (a.attnum is null or not k.conkey @> array[a.attnum])
      ) as fks_sem_empresa,
      exists (select 1 from pg_roles r where r.rolname = 'admin_plataforma'
        and (has_table_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          -- Permissão concedida coluna a coluna não aparece em has_table_privilege.
          or has_any_column_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))
      ) as admin_tem_acesso
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
    where ${SCHEMA_DE_USUARIO} and c.relkind in ('r', 'p')
      and n.nspname || '.' || c.relname <> all(${[...TABELAS_DA_PLATAFORMA]}::text[])
    order by 1`.execute(db);

  for (const t of tabelas.rows) {
    if (t.empresa_tipo !== 'uuid') add(t.tabela, 'sem coluna empresa_id uuid');
    else if (!t.empresa_not_null) add(t.tabela, 'empresa_id aceita nulo');
    if (!t.rls) add(t.tabela, 'RLS desativado');
    if (!t.forcado) add(t.tabela, 'RLS não forçado');

    const permissivas = t.politicas.filter((p) => p.permissiva);
    const temPadrao = permissivas.some(
      (p) => p.cmd === '*' && p.using === EXPRESSAO_DA_POLITICA && p.check === EXPRESSAO_DA_POLITICA,
    );
    if (!temPadrao) add(t.tabela, 'sem a política padrão (USING e WITH CHECK pela empresa da transação)');
    // Políticas permissivas somam acesso (OR): qualquer expressão diferente da padrão pode abrir a tabela.
    for (const p of permissivas) {
      if ([p.using, p.check].some((e) => e !== null && e !== EXPRESSAO_DA_POLITICA)) {
        add(t.tabela, 'política permissiva diferente da padrão');
        break;
      }
    }
    for (const fk of t.fks_sem_empresa) add(t.tabela, `chave estrangeira sem empresa_id: ${fk}`);
    if (t.admin_tem_acesso) add(t.tabela, 'admin_plataforma tem permissão em tabela de empresa');
  }

  const papeis = await sql<{ nome: string; rolsuper: boolean | null; rolbypassrls: boolean | null }>`
    select esperado.nome, r.rolsuper, r.rolbypassrls
    from unnest(${[...PAPEIS_SEM_BYPASS]}::text[]) as esperado(nome)
    left join pg_roles r on r.rolname = esperado.nome`.execute(db);
  for (const p of papeis.rows) {
    if (p.rolsuper === null) add(p.nome, 'papel não existe');
    else if (p.rolsuper || p.rolbypassrls) add(p.nome, 'papel é superusuário ou tem BYPASSRLS');
  }

  // Nenhum dos dois pode ser membro de outro papel: com o vínculo, admin_plataforma faria SET ROLE
  // app (ou outro papel) e ganharia o acesso dele, mesmo com NOINHERIT.
  const vinculos = await sql<{ membro: string; papel: string }>`
    select m.rolname as membro, p.rolname as papel
    from pg_auth_members a
    join pg_roles m on m.oid = a.member
    join pg_roles p on p.oid = a.roleid
    where m.rolname = any(${[...PAPEIS_SEM_BYPASS]}::text[])
    order by 1, 2`.execute(db);
  for (const v of vinculos.rows) add(v.membro, `é membro do papel ${v.papel}`);

  // Nada pode pertencer a app nem a admin_plataforma: o dono ignora o RLS sem FORCE e pode desligá-lo.
  const donos = await sql<{ objeto: string; papel: string }>`
    select n.nspname || '.' || c.relname as objeto, r.rolname as papel
      from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_roles r on r.oid = c.relowner
      where r.rolname = any(${[...PAPEIS_SEM_BYPASS]}::text[])
    union all
    select n.nspname || '.' || p.proname, r.rolname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_roles r on r.oid = p.proowner
      where r.rolname = any(${[...PAPEIS_SEM_BYPASS]}::text[])
    union all
    select n.nspname::text, r.rolname
      from pg_namespace n join pg_roles r on r.oid = n.nspowner where r.rolname = any(${[...PAPEIS_SEM_BYPASS]}::text[])`.execute(
    db,
  );
  for (const d of donos.rows) add(d.objeto, `pertence ao papel ${d.papel}`);

  const soDeInclusao = await sql<{ tabela: string; existe: boolean; papel: string | null }>`
    select t.nome as tabela, to_regclass(t.nome) is not null as existe, r.rolname as papel
    from unnest(${[...TABELAS_SO_DE_INCLUSAO]}::text[]) as t(nome)
    left join pg_roles r on r.rolname = any(${[...PAPEIS_SEM_BYPASS]}::text[])
      and to_regclass(t.nome) is not null
      and (has_table_privilege(r.oid, to_regclass(t.nome), 'UPDATE,DELETE,TRUNCATE')
        or has_any_column_privilege(r.oid, to_regclass(t.nome), 'UPDATE'))
    order by 1, 3`.execute(db);
  for (const t of soDeInclusao.rows) {
    if (!t.existe) add(t.tabela, 'tabela só de inclusão não existe');
    else if (t.papel) add(t.tabela, `${t.papel} pode alterar ou apagar em tabela só de inclusão`);
  }

  // Views e views materializadas rodam com o dono e ignoram o RLS, salvo security_invoker.
  const views = await sql<{ nome: string }>`
    select n.nspname || '.' || c.relname as nome
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where ${SCHEMA_DE_USUARIO} and (c.relkind = 'm' or (c.relkind = 'v' and not exists (
      select 1 from unnest(coalesce(c.reloptions, '{}')) o where o ~* '^security_invoker=(true|on|1|yes)$')))`.execute(db);
  for (const v of views.rows) add(v.nome, 'view sem security_invoker');

  const definers = await sql<{ nome: string }>`
    select n.nspname || '.' || p.proname as nome
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where ${SCHEMA_DE_USUARIO} and p.prosecdef and n.nspname || '.' || p.proname <> all(${[...FUNCOES_SECURITY_DEFINER_REVISADAS]}::text[])`.execute(
    db,
  );
  for (const f of definers.rows) add(f.nome, 'função SECURITY DEFINER fora da lista revisada');

  return problemas;
}
