// T5: auditoria, só de inclusão (CA10). Numerada 0003 porque a 0002 é da T3 (contas e sessões);
// esta não depende dela.
// - registro_acesso: tabela de empresa (RLS). Acessos e ações dentro de uma empresa, inclusive as
//   do administrador sobre ela. O RH a consulta na T17 e não consegue alterar nem apagar nada.
// - auditoria_administrador: tabela da plataforma (ADR-007), fora do RLS. Todo comando do
//   administrador, com o operador. Só o admin_plataforma lê e inclui; o app não a vê.
// Nenhum papel além do dono tem UPDATE, DELETE ou TRUNCATE nas duas (conferido no catálogo).
import { type Kysely, sql } from 'kysely';
import { aplicarIsolamentoPorEmpresa } from '../isolamento.js';

const NOME_DE_EVENTO = "'^[a-z][a-z0-9_]{0,40}(\\.[a-z][a-z0-9_]{0,40}){1,3}$'";

export async function up(db: Kysely<unknown>): Promise<void> {
  // Só ids e códigos: nenhum texto livre, para não guardar CPF, nome ou conteúdo de holerite.
  // O ip fica para o registro de acesso a aplicações; é o único dado pessoal da tabela.
  await sql`
    create table registro_acesso (
      empresa_id uuid not null references empresa (id),
      id uuid not null default gen_random_uuid(),
      ocorrido_em timestamptz not null default now(),
      evento text not null check (evento ~ ${sql.raw(NOME_DE_EVENTO)}),
      resultado text not null check (resultado in ('sucesso', 'falha')),
      ator_tipo text not null check (ator_tipo in ('funcionario', 'rh', 'administrador', 'sistema', 'anonimo')),
      ator_id uuid,
      alvo_tipo text check (alvo_tipo ~ '^[a-z][a-z0-9_]{0,40}$'),
      alvo_id uuid,
      ip inet,
      primary key (empresa_id, id),
      check ((alvo_tipo is null) = (alvo_id is null)),
      check (ator_tipo not in ('funcionario', 'rh') or ator_id is not null)
    )`.execute(db);
  await sql`create index registro_acesso_empresa_data_idx on registro_acesso (empresa_id, ocorrido_em desc)`.execute(db);
  await aplicarIsolamentoPorEmpresa(db, 'registro_acesso');
  // Sem UPDATE e sem DELETE. Sem id nem ocorrido_em no INSERT: a data vem do banco.
  await sql`grant select on registro_acesso to app`.execute(db);
  await sql`grant insert (empresa_id, evento, resultado, ator_tipo, ator_id, alvo_tipo, alvo_id, ip)
    on registro_acesso to app`.execute(db);

  // Sem chave estrangeira para empresa: o registro do administrador sobrevive à exclusão da
  // empresa (T24), que também é registrada aqui.
  await sql`
    create table auditoria_administrador (
      id uuid primary key default gen_random_uuid(),
      ocorrido_em timestamptz not null default now(),
      operador text not null check (length(operador) between 1 and 100),
      acao text not null check (acao ~ ${sql.raw(NOME_DE_EVENTO)}),
      resultado text not null check (resultado in ('sucesso', 'falha')),
      simulacao boolean not null,
      empresa_id uuid
    )`.execute(db);
  await sql`create index auditoria_administrador_data_idx on auditoria_administrador (ocorrido_em desc)`.execute(db);
  await sql`grant select on auditoria_administrador to admin_plataforma`.execute(db);
  await sql`grant insert (operador, acao, resultado, simulacao, empresa_id)
    on auditoria_administrador to admin_plataforma`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table auditoria_administrador`.execute(db);
  await sql`drop table registro_acesso`.execute(db);
}
