// T19: papéis do banco e tabelas da plataforma (empresa e tarefa). Roda com o papel dono, que
// precisa de CREATEROLE. Senhas não entram em migração: quem opera o banco define as de app e
// admin_plataforma depois (no local e no CI, banco:preparar).
import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // app: o papel da aplicação. Não é dono de nada e não ignora o RLS.
  await sql`create role app login nosuperuser nobypassrls nocreatedb nocreaterole noinherit`.execute(db);
  // admin_plataforma: comandos do administrador. Só tem permissão em tabelas da plataforma (ADR-007).
  await sql`create role admin_plataforma login nosuperuser nobypassrls nocreatedb nocreaterole noinherit`.execute(db);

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
