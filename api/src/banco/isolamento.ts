import { type Kysely, sql } from 'kysely';

/**
 * Empresa da transação atual. O nullif é obrigatório: depois de um set_config local, a variável
 * volta como texto vazio (e não nulo) na mesma conexão, e ''::uuid daria erro de conversão.
 * Sem empresa definida, a comparação dá nulo e a consulta devolve zero linhas (falha fechada).
 */
export const EMPRESA_DA_TRANSACAO = "nullif(current_setting('app.empresa_id', true), '')::uuid";

/**
 * Política padrão de toda tabela de empresa (plano técnico, 1.1): RLS ativado e forçado, com
 * USING e WITH CHECK. Use nas migrações logo depois de criar a tabela.
 */
export async function aplicarIsolamentoPorEmpresa(db: Kysely<unknown>, tabela: string): Promise<void> {
  const t = sql.table(tabela);
  const empresaAtual = sql.raw(EMPRESA_DA_TRANSACAO);
  await sql`alter table ${t} enable row level security`.execute(db);
  await sql`alter table ${t} force row level security`.execute(db);
  await sql`
    create policy isolamento_por_empresa on ${t}
      using (empresa_id = ${empresaAtual})
      with check (empresa_id = ${empresaAtual})`.execute(db);
}
