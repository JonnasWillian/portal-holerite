// T19: papéis do banco e tabelas da plataforma (empresa e tarefa). Roda com o papel dono, que
// precisa de CREATEROLE. Senhas não entram em migração: quem opera o banco define as de app e
// admin_plataforma depois (no local e no CI, banco:preparar).
import { type Kysely, sql } from 'kysely';

/**
 * Papéis são do cluster, não do banco: num banco recriado ou num segundo banco do mesmo cluster eles
 * já existem (DEF-002). O papel existente termina com os atributos de quem nasce aqui: o dono alinha
 * o que pode (LOGIN, CREATEROLE, INHERIT, limite de conexões) e a migração falha se sobrar algo que
 * daria mais acesso do que o papel novo teria (atributo, vínculo, permissão ou configuração própria),
 * para um superusuário revisar. Nada é afrouxado. Uma data de expiração (VALID UNTIL) só restringe e
 * fica como está.
 */
async function criarOuAlinharPapel(db: Kysely<unknown>, nome: 'app' | 'admin_plataforma'): Promise<void> {
  const papel = sql.id(nome);
  const { rows } = await sql<{ existe: boolean }>`
    select exists (select from pg_roles where rolname = ${nome}) as existe`.execute(db);
  if (!rows[0].existe) {
    await sql`create role ${papel} login nosuperuser nobypassrls nocreatedb nocreaterole noinherit`.execute(db);
    return;
  }

  await sql`alter role ${papel} login nocreaterole noinherit connection limit -1`.execute(db);
  const { rows: sobras } = await sql<{ sobra: string }>`
    select v.sobra from pg_roles r, lateral (values
      (r.rolsuper, 'SUPERUSER'),
      (r.rolbypassrls, 'BYPASSRLS'),
      (r.rolreplication, 'REPLICATION'),
      (r.rolcreatedb, 'CREATEDB'),
      (exists (select from pg_db_role_setting s where s.setrole = r.oid), 'configuração própria (ALTER ROLE ... SET)'),
      (exists (select from pg_auth_members m where m.member = r.oid), 'é membro de outro papel'),
      (exists (select from pg_auth_members m where m.roleid = r.oid and m.member <> (select oid from pg_roles where rolname = current_user)),
        'outro papel é membro dele'),
      (exists (select from pg_parameter_acl p, aclexplode(p.paracl) a where a.grantee = r.oid), 'permissão em parâmetro do servidor'),
      (has_database_privilege(r.oid, current_database(), 'CREATE'), 'CREATE no banco'),
      (has_schema_privilege(r.oid, 'public', 'CREATE'), 'CREATE no schema public')
    ) as v (diverge, sobra)
    where r.rolname = ${nome} and v.diverge`.execute(db);
  if (sobras.length > 0) {
    throw new Error(
      `O papel ${nome} já existe com acesso ou configuração além do papel criado por esta migração: ` +
        `${sobras.map((s) => s.sobra).join(', ')}. Um superusuário precisa retirar isso ou apagar o papel (DEF-002).`,
    );
  }
}

export async function up(db: Kysely<unknown>): Promise<void> {
  // app: o papel da aplicação. Não é dono de nada e não ignora o RLS.
  await criarOuAlinharPapel(db, 'app');
  // admin_plataforma: comandos do administrador. Só tem permissão em tabelas da plataforma (ADR-007).
  await criarOuAlinharPapel(db, 'admin_plataforma');

  await sql`
    create table empresa (
      id uuid primary key default gen_random_uuid(),
      subdominio text not null unique check (subdominio ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
      nome text not null check (length(nome) between 1 and 200),
      situacao text not null default 'ativa' check (situacao in ('ativa', 'suspensa')),
      criada_em timestamptz not null default now()
    )`.execute(db);
  // A aplicação lê só o necessário para resolver o endereço; não altera empresas.
  await sql`grant select (id, subdominio, nome, situacao) on empresa to app`.execute(db);
  await sql`grant select on empresa to admin_plataforma`.execute(db);

  // Fora do RLS porque o executor escolhe a próxima tarefa de qualquer empresa antes de saber
  // qual é; depois roda o manipulador dentro da empresa da linha. Sem dado pessoal.
  await sql`
    create table tarefa (
      id uuid primary key default gen_random_uuid(),
      empresa_id uuid not null references empresa (id),
      tipo text not null check (tipo ~ '^[a-z][a-z0-9_.-]{0,62}$'),
      referencia_id uuid,
      situacao text not null default 'pendente' check (situacao in ('pendente', 'concluida', 'falhou')),
      tentativas integer not null default 0 check (tentativas >= 0),
      disponivel_em timestamptz not null default now(),
      criada_em timestamptz not null default now(),
      concluida_em timestamptz
    )`.execute(db);
  await sql`create index tarefa_empresa_idx on tarefa (empresa_id, situacao)`.execute(db);
  await sql`create index tarefa_pendente_idx on tarefa (disponivel_em) where situacao = 'pendente'`.execute(db);
  await sql`grant select on tarefa to app`.execute(db);
  await sql`grant insert (empresa_id, tipo, referencia_id) on tarefa to app`.execute(db);
  await sql`grant update (situacao, tentativas, disponivel_em, concluida_em) on tarefa to app`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table tarefa`.execute(db);
  await sql`drop table empresa`.execute(db);
  await sql`drop role admin_plataforma`.execute(db);
  await sql`drop role app`.execute(db);
}
