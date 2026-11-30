// T3: contas por empresa (funcionário e RH) e sessão no servidor (ADR-011). As três tabelas são de
// empresa: empresa_id NOT NULL, chaves com empresa_id e a política padrão de isolamento.
import { type Kysely, sql } from 'kysely';
import { aplicarIsolamentoPorEmpresa } from '../isolamento.js';

export async function up(db: Kysely<unknown>): Promise<void> {
  // CPF e matrícula são únicos dentro da empresa, não na plataforma (CA15). senha_hash fica nulo até
  // o primeiro acesso (T11). Só Argon2id no formato PHC.
  await sql`
    create table funcionario (
      empresa_id uuid not null references empresa (id),
      id uuid not null default gen_random_uuid(),
      nome text not null check (length(nome) between 1 and 200),
      cpf text not null check (cpf ~ '^[0-9]{11}$'),
      matricula text not null check (length(matricula) between 1 and 40),
      senha_hash text check (senha_hash like '$argon2id$%'),
      situacao text not null default 'ativo' check (situacao in ('ativo', 'desativado')),
      criado_em timestamptz not null default now(),
      primary key (empresa_id, id),
      unique (empresa_id, cpf),
      unique (empresa_id, matricula)
    )`.execute(db);
  await aplicarIsolamentoPorEmpresa(db, 'funcionario');
  // O cadastro (T7) e a troca de senha (T11, T14) acrescentam INSERT e UPDATE.
  await sql`grant select on funcionario to app`.execute(db);

  // RH entra com e-mail (R-01), único dentro da empresa, sempre em minúsculas.
  await sql`
    create table usuario_rh (
      empresa_id uuid not null references empresa (id),
      id uuid not null default gen_random_uuid(),
      nome text not null check (length(nome) between 1 and 200),
      email text not null check (email = lower(email) and email like '%_@_%' and length(email) <= 254),
      senha_hash text not null check (senha_hash like '$argon2id$%'),
      situacao text not null default 'ativo' check (situacao in ('ativo', 'desativado')),
      criado_em timestamptz not null default now(),
      primary key (empresa_id, id),
      unique (empresa_id, email)
    )`.execute(db);
  await aplicarIsolamentoPorEmpresa(db, 'usuario_rh');
  await sql`grant select on usuario_rh to app`.execute(db);

  // Sessão no servidor: o cookie leva um token aleatório; aqui fica só o hash (SHA-256). Como a
  // tabela tem RLS, a sessão de outra empresa simplesmente não existe (plano técnico, 1.2).
  await sql`
    create table sessao (
      empresa_id uuid not null references empresa (id),
      token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
      tipo text not null check (tipo in ('funcionario', 'rh')),
      funcionario_id uuid,
      usuario_rh_id uuid,
      criada_em timestamptz not null default now(),
      expira_em timestamptz not null,
      primary key (empresa_id, token_hash),
      foreign key (empresa_id, funcionario_id) references funcionario (empresa_id, id) on delete cascade,
      foreign key (empresa_id, usuario_rh_id) references usuario_rh (empresa_id, id) on delete cascade,
      check (
        (tipo = 'funcionario' and funcionario_id is not null and usuario_rh_id is null)
        or (tipo = 'rh' and usuario_rh_id is not null and funcionario_id is null)
      )
    )`.execute(db);
  await sql`create index sessao_funcionario_idx on sessao (empresa_id, funcionario_id)`.execute(db);
  await sql`create index sessao_usuario_rh_idx on sessao (empresa_id, usuario_rh_id)`.execute(db);
  await aplicarIsolamentoPorEmpresa(db, 'sessao');
  await sql`grant select, insert, delete on sessao to app`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table sessao`.execute(db);
  await sql`drop table usuario_rh`.execute(db);
  await sql`drop table funcionario`.execute(db);
}
