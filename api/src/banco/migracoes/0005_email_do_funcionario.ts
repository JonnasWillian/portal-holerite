// Mudança aprovada em 2026-11-29: o funcionário também entra com o e-mail cadastrado. O e-mail é
// opcional, guardado em minúsculas e único dentro da empresa; o mesmo e-mail em duas empresas são
// duas contas (CA15). A tabela já tem a política padrão de isolamento, que vale para a coluna nova.
// Numerada 0005 porque a T5 usa 0003 e a T4 usa 0004.
import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table funcionario
      add column email text
        constraint funcionario_email_formato check (email = lower(email) and email ~ '^[^[:space:]@]+@[^[:space:]@]+$' and length(email) <= 254),
      add constraint funcionario_empresa_email_key unique (empresa_id, email),
      -- Com @ o identificador da entrada é sempre e-mail: a matrícula não pode ter @.
      add constraint funcionario_matricula_sem_arroba check (position('@' in matricula) = 0)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table funcionario
      drop constraint funcionario_matricula_sem_arroba,
      drop constraint funcionario_empresa_email_key,
      drop column email`.execute(db);
}
