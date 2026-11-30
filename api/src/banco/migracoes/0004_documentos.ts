// T4: holerites (metadados) e o conteúdo do PDF, em tabelas separadas (plano técnico 1.2, ADR-009).
// As duas são de empresa: empresa_id NOT NULL, chaves com empresa_id e a política padrão.
// Numerada 0004 porque a T5 usa 0003 no ramo dela; assim a ordem não quebra quando os ramos se
// juntarem. A carga (T8) acrescenta INSERT; versões e substituição são da T9.
import { type Kysely, sql } from 'kysely';
import { aplicarIsolamentoPorEmpresa } from '../isolamento.js';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table documento (
      empresa_id uuid not null references empresa (id),
      id uuid not null default gen_random_uuid(),
      funcionario_id uuid not null,
      competencia text not null check (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      tipo text not null check (tipo ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(tipo) <= 40),
      tipo_rotulo text not null check (length(tipo_rotulo) between 1 and 60),
      sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
      tamanho_bytes integer not null check (tamanho_bytes > 0),
      -- Nulo enquanto não publicado (T9): o funcionário só vê o que foi publicado.
      publicado_em timestamptz,
      criado_em timestamptz not null default now(),
      primary key (empresa_id, id),
      foreign key (empresa_id, funcionario_id) references funcionario (empresa_id, id)
    )`.execute(db);
  await sql`create index documento_funcionario_idx on documento (empresa_id, funcionario_id, competencia desc)`.execute(db);
  await aplicarIsolamentoPorEmpresa(db, 'documento');
  await sql`grant select on documento to app`.execute(db);

  // O PDF como foi recebido, byte a byte (CA3). Imutável: o app só lê.
  await sql`
    create table documento_arquivo (
      empresa_id uuid not null,
      documento_id uuid not null,
      conteudo bytea not null,
      primary key (empresa_id, documento_id),
      foreign key (empresa_id, documento_id) references documento (empresa_id, id) on delete cascade
    )`.execute(db);
  await aplicarIsolamentoPorEmpresa(db, 'documento_arquivo');
  await sql`grant select on documento_arquivo to app`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table documento_arquivo`.execute(db);
  await sql`drop table documento`.execute(db);
}
