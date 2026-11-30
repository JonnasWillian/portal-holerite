import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FileMigrationProvider, type MigrationResultSet, Migrator, NO_MIGRATIONS } from 'kysely/migration';
import { criarKysely } from './conexao.js';

export const PASTA_MIGRACOES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migracoes');

export type ComandoDeMigracao = 'up' | 'down' | 'latest' | 'reset' | 'status';
export const COMANDOS: readonly ComandoDeMigracao[] = ['up', 'down', 'latest', 'reset', 'status'];

export interface OpcoesDeMigracao {
  pasta?: string;
  /** Tabelas de controle; mudam só nos testes, para não tocar nas reais. */
  tabela?: string;
  tabelaDeTrava?: string;
}

export interface SituacaoDaMigracao {
  nome: string;
  aplicadaEm: Date | null;
}

export type ResultadoDaMigracao =
  | { comando: 'status'; migracoes: SituacaoDaMigracao[] }
  | { comando: Exclude<ComandoDeMigracao, 'status'>; aplicadas: { nome: string; direcao: 'Up' | 'Down' }[] };

/**
 * Executa as migrações com a conexão de dono (DATABASE_URL_DONO), sempre direta, nunca pelo pooler
 * em modo transação (plano técnico, 1.1). Cada migração tem up e down.
 */
export async function migrar(
  urlDono: string,
  comando: ComandoDeMigracao,
  opcoes: OpcoesDeMigracao = {},
): Promise<ResultadoDaMigracao> {
  const pasta = opcoes.pasta ?? PASTA_MIGRACOES;
  // Sem nenhuma migração ainda, o build não gera a pasta; isso equivale a uma lista vazia.
  const existePasta = await fs.stat(pasta).then(
    () => true,
    () => false,
  );
  const db = criarKysely(urlDono, 1);
  const migrator = new Migrator({
    db,
    provider: existePasta
      ? new FileMigrationProvider({ fs, path, migrationFolder: pasta })
      : { getMigrations: async () => ({}) },
    migrationTableName: opcoes.tabela,
    migrationLockTableName: opcoes.tabelaDeTrava,
  });

  try {
    if (comando === 'status') {
      const migracoes = await migrator.getMigrations();
      return {
        comando,
        migracoes: migracoes.map((m) => ({ nome: m.name, aplicadaEm: m.executedAt ?? null })),
      };
    }

    const resultado: MigrationResultSet =
      comando === 'up'
        ? await migrator.migrateUp()
        : comando === 'down'
          ? await migrator.migrateDown()
          : comando === 'reset'
            ? await migrator.migrateTo(NO_MIGRATIONS)
            : await migrator.migrateToLatest();

    if (resultado.error) {
      const falhou = resultado.results?.find((r) => r.status === 'Error')?.migrationName;
      throw new Error(`Migração falhou${falhou ? ` em ${falhou}` : ''}`, { cause: resultado.error });
    }
    return {
      comando,
      aplicadas: (resultado.results ?? []).map((r) => ({ nome: r.migrationName, direcao: r.direction })),
    };
  } finally {
    await db.destroy();
  }
}
